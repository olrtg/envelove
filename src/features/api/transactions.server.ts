import { and, asc, eq, gt, gte, inArray, ne, or } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { z } from 'zod'

import { db } from '#/db'
import { accounts, payees, plans, transactions } from '#/db/schema'
import { canAccessPlan } from '#/features/plans/plan-access.server'
import {
  transactionAmountSchema,
  transactionDateSchema,
  transactionMemoSchema,
} from '#/features/transactions/transaction.schemas'
import {
  deleteOwnedTransaction,
  insertOwnedTransaction,
  updateOwnedTransaction,
} from '#/features/transactions/transactions.server'
import type {
  MutationFailure,
  MutationResult,
} from '#/features/transactions/transactions.server'

import { ApiError } from './api.server'

const id = z.string().min(1).max(256)

// A Transaction has one of: a Payee by ID, a Payee by name (found or created),
// or another Account for a Transfer. Leaving all out means No Payee.
const payeeFields = {
  payee_id: id.nullable().optional(),
  payee_name: z.string().trim().min(1).max(200).optional(),
  transfer_account_id: id.optional(),
}

const payeeChoice = (value: {
  payee_id?: string | null
  payee_name?: string
  transfer_account_id?: string
}) =>
  [
    value.payee_id !== undefined,
    value.payee_name,
    value.transfer_account_id,
  ].filter(Boolean).length <= 1

const onePayee = {
  message: 'Send at most one of payee_id, payee_name, and transfer_account_id.',
}

const newTransaction = z
  .object({
    account_id: id,
    date: transactionDateSchema,
    amount: transactionAmountSchema,
    memo: transactionMemoSchema.optional(),
    cleared: z.boolean().optional(),
    category_id: id.nullable().optional(),
    import_id: z.string().trim().min(1).max(36).optional(),
    ...payeeFields,
  })
  .refine(payeeChoice, onePayee)

export const createTransactionsBody = z.union([
  z.object({ transaction: newTransaction }),
  z.object({ transactions: z.array(newTransaction).min(1).max(500) }),
])

export const updateTransactionBody = z
  .object({
    account_id: id.optional(),
    date: transactionDateSchema.optional(),
    amount: transactionAmountSchema.optional(),
    memo: transactionMemoSchema.optional(),
    cleared: z.boolean().optional(),
    category_id: id.nullable().optional(),
    ...payeeFields,
  })
  .refine(payeeChoice, onePayee)

export const listTransactionsQuery = z.object({
  since_date: transactionDateSchema.optional(),
  account_id: id.optional(),
  category_id: id.optional(),
  payee_id: id.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  cursor: z.string().max(512).optional(),
})

const failures: Record<MutationFailure, [number, string, string]> = {
  account_closed: [409, 'account_closed', 'The account is closed.'],
  confirmation_required: [
    409,
    'reconciled',
    'Reconciled transactions can only be changed in the app.',
  ],
  integrity_error: [409, 'conflict', 'The transfer could not be changed.'],
  invalid_account: [
    400,
    'invalid_account',
    'A transfer needs two different open accounts in the same plan.',
  ],
  invalid_amount: [
    400,
    'invalid_amount',
    'amount must be in milliunits and match the currency, such as 12340 for 12.34.',
  ],
  invalid_category: [
    400,
    'invalid_category',
    'category_id is not a category this transaction can use.',
  ],
  invalid_cleared: [
    400,
    'invalid_cleared',
    'A transaction dated after today cannot be cleared.',
  ],
  invalid_payee: [
    400,
    'invalid_payee',
    'payee_id is not a payee in this plan.',
  ],
  not_found: [404, 'not_found', 'Transaction or account not found.'],
}

function unwrap(result: MutationResult) {
  if (result.status === 'ok') return result.payload
  const [status, code, message] = failures[result.status]
  throw new ApiError(status, code, message)
}

function payeeInput(value: {
  payee_id?: string | null
  payee_name?: string
  transfer_account_id?: string
}) {
  if (value.transfer_account_id)
    return { kind: 'transfer', accountId: value.transfer_account_id } as const
  if (value.payee_name)
    return { kind: 'create', name: value.payee_name } as const
  return { kind: 'ordinary', payeeId: value.payee_id ?? null } as const
}

// Accounts and Transactions are checked against the plan in the path, since
// the shared transaction code only checks that the key's owner can open them.
function requireAccountsInPlan(planId: string, accountIds: string[]) {
  const unique = [...new Set(accountIds)]
  const found = db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.planId, planId), inArray(accounts.id, unique)))
    .all()
  if (found.length !== unique.length)
    throw new ApiError(404, 'not_found', 'Account not found in this plan.')
}

const counterpart = alias(transactions, 'counterpart')

function selectTransactions(userId: string, planId: string, where?: SQL) {
  return db
    .select({
      id: transactions.id,
      account_id: transactions.accountId,
      date: transactions.date,
      amount: transactions.amount,
      memo: transactions.memo,
      cleared: transactions.cleared,
      reconciled: transactions.reconciled,
      category_id: transactions.categoryId,
      payee_id: transactions.payeeId,
      payee_name: payees.name,
      transfer_account_id: counterpart.accountId,
      transfer_transaction_id: counterpart.id,
      import_id: transactions.importId,
      created_at: transactions.createdAt,
      updated_at: transactions.updatedAt,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(payees, eq(payees.id, transactions.payeeId))
    .leftJoin(
      counterpart,
      and(
        eq(counterpart.transferId, transactions.transferId),
        ne(counterpart.id, transactions.id),
      ),
    )
    .where(
      and(
        eq(accounts.planId, planId),
        canAccessPlan(userId, accounts.planId),
        where,
      ),
    )
}

function requireTransaction(userId: string, planId: string, txId: string) {
  const row = selectTransactions(
    userId,
    planId,
    eq(transactions.id, txId),
  ).get()
  if (!row) throw new ApiError(404, 'not_found', 'Transaction not found.')
  return row
}

const encodeCursor = (date: string, rowId: string) =>
  Buffer.from(JSON.stringify([date, rowId])).toString('base64url')

function decodeCursor(cursor: string) {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(cursor, 'base64url').toString(),
    )
    const [date, rowId] = z.tuple([z.string(), z.string()]).parse(value)
    return { date, rowId }
  } catch {
    throw new ApiError(400, 'invalid_cursor', 'cursor is not valid.')
  }
}

// Oldest first, so a script can page forward from since_date.
export function listTransactions(
  userId: string,
  planId: string,
  query: z.infer<typeof listTransactionsQuery>,
) {
  const after = query.cursor ? decodeCursor(query.cursor) : null
  const rows = selectTransactions(
    userId,
    planId,
    and(
      query.since_date ? gte(transactions.date, query.since_date) : undefined,
      query.account_id
        ? eq(transactions.accountId, query.account_id)
        : undefined,
      query.category_id
        ? eq(transactions.categoryId, query.category_id)
        : undefined,
      query.payee_id ? eq(transactions.payeeId, query.payee_id) : undefined,
      after
        ? or(
            gt(transactions.date, after.date),
            and(
              eq(transactions.date, after.date),
              gt(transactions.id, after.rowId),
            ),
          )
        : undefined,
    ),
  )
    .orderBy(asc(transactions.date), asc(transactions.id))
    .limit(query.limit + 1)
    .all()
  const more = rows.length > query.limit
  if (more) rows.pop()
  const last = rows.at(-1)
  return {
    transactions: rows,
    next_cursor: more && last ? encodeCursor(last.date, last.id) : null,
  }
}

// Creates every new transaction or none. One whose import_id its account
// already has is skipped and listed in duplicate_import_ids.
export function createTransactions(
  userId: string,
  planId: string,
  today: string,
  body: z.infer<typeof createTransactionsBody>,
) {
  const items = 'transaction' in body ? [body.transaction] : body.transactions
  requireAccountsInPlan(
    planId,
    items.flatMap((item) =>
      item.transfer_account_id
        ? [item.account_id, item.transfer_account_id]
        : [item.account_id],
    ),
  )
  const plan = db
    .select({ clearedByDefault: plans.defaultTransactionCleared })
    .from(plans)
    .where(eq(plans.id, planId))
    .get()!

  return db.transaction((tx) => {
    const createdIds: string[] = []
    const duplicateImportIds: string[] = []
    for (const item of items) {
      if (
        item.import_id &&
        tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(
            and(
              eq(transactions.accountId, item.account_id),
              eq(transactions.importId, item.import_id),
            ),
          )
          .get()
      ) {
        duplicateImportIds.push(item.import_id)
        continue
      }
      const payload = unwrap(
        insertOwnedTransaction({
          accountId: item.account_id,
          ownerId: userId,
          today,
          importId: item.import_id ?? null,
          categoryId: item.category_id ?? null,
          date: item.date,
          payee: payeeInput(item),
          memo: item.memo ?? null,
          amount: item.amount,
          cleared:
            item.cleared ?? (plan.clearedByDefault && item.date <= today),
        }),
      )
      createdIds.push(...payload.transactions.map((row) => row.id))
    }
    const created = createdIds.length
      ? selectTransactions(userId, planId, inArray(transactions.id, createdIds))
          .orderBy(asc(transactions.date), asc(transactions.id))
          .all()
      : []
    return {
      transaction_ids: created.map((row) => row.id),
      transactions: created,
      duplicate_import_ids: duplicateImportIds,
    }
  })
}

// Fields left out keep their current values.
export function updateTransaction(
  userId: string,
  planId: string,
  txId: string,
  today: string,
  body: z.infer<typeof updateTransactionBody>,
) {
  const current = requireTransaction(userId, planId, txId)
  // The app keeps reconciled rows cleared, so say so instead of ignoring it.
  if (current.reconciled && body.cleared === false)
    throw new ApiError(
      409,
      'reconciled',
      'Reconciled transactions stay cleared. Unreconcile it in the app first.',
    )
  const accountId = body.account_id ?? current.account_id
  const changesPayee =
    body.payee_id !== undefined ||
    body.payee_name !== undefined ||
    body.transfer_account_id !== undefined
  const payee = changesPayee
    ? payeeInput(body)
    : current.transfer_account_id
      ? ({ kind: 'transfer', accountId: current.transfer_account_id } as const)
      : ({ kind: 'ordinary', payeeId: current.payee_id } as const)
  requireAccountsInPlan(
    planId,
    payee.kind === 'transfer' ? [accountId, payee.accountId] : [accountId],
  )
  unwrap(
    updateOwnedTransaction({
      id: txId,
      ownerId: userId,
      today,
      accountId,
      // The script chose a different payee, so a Transfer may become ordinary.
      confirmUnlink: true,
      categoryId:
        body.category_id !== undefined ? body.category_id : current.category_id,
      date: body.date ?? current.date,
      payee,
      memo: body.memo !== undefined ? body.memo : current.memo,
      amount: body.amount ?? current.amount,
      cleared: body.cleared ?? current.cleared,
    }),
  )
  return { transaction: requireTransaction(userId, planId, txId) }
}

export function deleteTransaction(
  userId: string,
  planId: string,
  txId: string,
) {
  requireTransaction(userId, planId, txId)
  const payload = unwrap(deleteOwnedTransaction({ id: txId, ownerId: userId }))
  return { deleted_transaction_ids: payload.removedTransactionIds }
}
