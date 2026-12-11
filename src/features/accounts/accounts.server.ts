import { and, asc, eq, inArray, isNull, lte, max, ne, sql } from 'drizzle-orm'

import { db } from '#/db'
import {
  amountMatchesCurrency,
  currentDayInZone,
} from '#/features/transactions/transaction-money'
import { resolveOrdinaryPayee } from '#/features/transactions/transactions.server'
import {
  accounts,
  categories,
  categoryGroups,
  plans,
  transactions,
} from '#/db/schema'
import { canAccessPlan } from '#/features/plans/plan-access.server'

import { loanAccountTypes } from '#/features/budget/budget.server'
import type { CurrencyCode } from '#/lib/country-profiles'
import type { AccountType, LoanPairing } from './account.schemas'
import { accountTypeDetails, paysLoan } from './account-types'

export type Account = typeof accounts.$inferSelect

export function findAccountsByPlanOwner({
  planId,
  ownerId,
  today,
}: {
  planId: string
  ownerId: string
  today: string
}) {
  return db
    .select({
      id: accounts.id,
      planId: accounts.planId,
      name: accounts.name,
      type: accounts.type,
      closed: accounts.closed,
      interestRate: accounts.interestRate,
      minimumPayment: accounts.minimumPayment,
      pairedCategoryId: accounts.pairedCategoryId,
      createdAt: accounts.createdAt,
      updatedAt: accounts.updatedAt,
      clearedBalance: sql<number>`coalesce(sum(case when ${transactions.cleared} then ${transactions.amount} end), 0)`,
      unclearedBalance: sql<number>`coalesce(sum(case when not ${transactions.cleared} then ${transactions.amount} end), 0)`,
      workingBalance: sql<number>`coalesce(sum(${transactions.amount}), 0)`,
    })
    .from(accounts)
    .innerJoin(plans, eq(accounts.planId, plans.id))
    .leftJoin(
      transactions,
      and(
        eq(transactions.accountId, accounts.id),
        lte(transactions.date, today),
      ),
    )
    .where(and(eq(accounts.planId, planId), canAccessPlan(ownerId)))
    .groupBy(accounts.id)
    .orderBy(asc(accounts.createdAt))
}

export function insertOwnedAccount({
  planId,
  ownerId,
  name,
  type,
  startingBalance = 0,
  timeZone,
  interestRate,
  minimumPayment,
  pairing,
}: {
  planId: string
  ownerId: string
  name: string
  type: AccountType
  startingBalance?: number
  timeZone?: string
  interestRate?: number | null
  minimumPayment?: number | null
  pairing?: LoanPairing
}) {
  return db.transaction(
    (tx) => {
      const ownedPlan = tx
        .select({ currencyCode: plans.currencyCode })
        .from(plans)
        .where(and(eq(plans.id, planId), canAccessPlan(ownerId)))
        .limit(1)
        .all()
        .at(0)

      if (!ownedPlan) return null
      if (
        !Number.isSafeInteger(startingBalance) ||
        !amountMatchesCurrency(startingBalance, ownedPlan.currencyCode)
      ) {
        throw new Error('Enter a valid starting balance in the plan currency.')
      }
      const loan = loanDetails(type, ownedPlan.currencyCode, {
        interestRate,
        minimumPayment,
      })

      let paymentGroupId: string | null = null
      if (accountTypeDetails[type].group === 'credit') {
        const existingGroup = tx
          .select({ id: categoryGroups.id })
          .from(categoryGroups)
          .where(
            and(
              eq(categoryGroups.planId, planId),
              eq(categoryGroups.kind, 'credit_card_payments'),
            ),
          )
          .limit(1)
          .all()
          .at(0)

        if (existingGroup) {
          paymentGroupId = existingGroup.id
        } else {
          const groupPosition = tx
            .select({ position: max(categoryGroups.position) })
            .from(categoryGroups)
            .where(eq(categoryGroups.planId, planId))
            .all()
            .at(0)?.position
          paymentGroupId =
            tx
              .insert(categoryGroups)
              .values({
                planId,
                name: 'Credit Card Payments',
                kind: 'credit_card_payments',
                position: (groupPosition ?? -1) + 1,
              })
              .returning({ id: categoryGroups.id })
              .all()
              .at(0)?.id ?? null
        }
      }

      const account = tx
        .insert(accounts)
        .values({ planId, name, type, ...loan })
        .returning()
        .all()
        .at(0)

      if (!account) throw new Error('Could not create Account')
      if (pairing) pairNewLoan(tx, account, pairing)

      if (paymentGroupId) {
        const categoryPosition = tx
          .select({ position: max(categories.position) })
          .from(categories)
          .where(eq(categories.categoryGroupId, paymentGroupId))
          .all()
          .at(0)?.position

        tx.insert(categories)
          .values({
            categoryGroupId: paymentGroupId,
            name,
            kind: 'credit_payment',
            creditAccountId: account.id,
            position: (categoryPosition ?? -1) + 1,
          })
          .run()
      } else if (accountTypeDetails[type].group === 'credit') {
        throw new Error('Could not create Credit Card Payments group')
      }

      if (startingBalance !== 0) {
        const group = accountTypeDetails[type].group
        let categoryId: string | null = null
        if (group === 'cash' || group === 'credit') {
          const inflow = tx
            .select({ id: categories.id })
            .from(categories)
            .innerJoin(
              categoryGroups,
              eq(categories.categoryGroupId, categoryGroups.id),
            )
            .where(
              and(
                eq(categoryGroups.planId, planId),
                eq(categories.kind, 'ready_to_assign'),
              ),
            )
            .get()
          if (!inflow) throw new Error('Ready to Assign is unavailable.')
          categoryId = inflow.id
        }
        const payee = resolveOrdinaryPayee(
          tx,
          { kind: 'create', name: 'Starting Balance' },
          planId,
        )
        if (!payee) throw new Error('Starting Balance payee is unavailable.')
        tx.insert(transactions)
          .values({
            accountId: account.id,
            amount: startingBalance,
            categoryId,
            payeeId: payee.payeeId,
            date: currentDayInZone(timeZone),
            cleared: true,
            startingBalance: true,
            createdByUserId: ownerId,
          })
          .run()
      }
      return account
    },
    { behavior: 'immediate' },
  )
}

export function updateOwnedAccount({
  id,
  ownerId,
  name,
  closed,
  interestRate,
  minimumPayment,
}: {
  id: string
  ownerId: string
  name: string
  closed: boolean
  interestRate?: number | null
  minimumPayment?: number | null
}) {
  return db.transaction(
    (tx) => {
      const ownedAccount = tx
        .select({
          id: accounts.id,
          type: accounts.type,
          currencyCode: plans.currencyCode,
        })
        .from(accounts)
        .innerJoin(plans, eq(accounts.planId, plans.id))
        .where(and(eq(accounts.id, id), canAccessPlan(ownerId)))
        .limit(1)
        .all()
        .at(0)

      if (!ownedAccount) return null

      const account = tx
        .update(accounts)
        .set({
          name,
          closed,
          ...loanDetails(ownedAccount.type, ownedAccount.currencyCode, {
            interestRate,
            minimumPayment,
          }),
          updatedAt: new Date(),
        })
        .where(eq(accounts.id, id))
        .returning()
        .all()
        .at(0)

      if (accountTypeDetails[ownedAccount.type].group === 'credit') {
        const paymentCategory = tx
          .update(categories)
          .set({ name, updatedAt: new Date() })
          .where(
            and(
              eq(categories.creditAccountId, id),
              eq(categories.kind, 'credit_payment'),
            ),
          )
          .returning({ id: categories.id })
          .all()
          .at(0)
        if (!paymentCategory) throw new Error('Credit Payment Category missing')
      }

      return account ?? null
    },
    { behavior: 'immediate' },
  )
}

// Only loans keep an interest rate and minimum payment; undefined leaves them.
function loanDetails(
  type: AccountType,
  currencyCode: CurrencyCode,
  details: { interestRate?: number | null; minimumPayment?: number | null },
) {
  if (accountTypeDetails[type].group !== 'loans') return {}
  if (
    details.minimumPayment != null &&
    !amountMatchesCurrency(details.minimumPayment, currencyCode)
  )
    throw new Error('Enter a valid minimum payment in the plan currency.')
  return details
}

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Pays a new loan from an unpaired visible Category, or from one created in an
// ordinary group, as YNAB offers when adding a loan.
function pairNewLoan(
  tx: DatabaseTransaction,
  account: { id: string; planId: string; type: AccountType },
  pairing: LoanPairing,
) {
  if (accountTypeDetails[account.type].group !== 'loans')
    throw new Error('Only a loan pays from a Category.')
  let categoryId: string | undefined
  if (pairing.kind === 'existing') {
    categoryId = tx
      .select({ id: categories.id })
      .from(categories)
      .innerJoin(
        categoryGroups,
        eq(categories.categoryGroupId, categoryGroups.id),
      )
      .leftJoin(accounts, eq(accounts.pairedCategoryId, categories.id))
      .where(
        and(
          eq(categories.id, pairing.categoryId),
          eq(categoryGroups.planId, account.planId),
          eq(categoryGroups.kind, 'ordinary'),
          eq(categories.kind, 'ordinary'),
          eq(categories.hidden, false),
          isNull(accounts.id),
        ),
      )
      .get()?.id
  } else {
    const group = tx
      .select({ id: categoryGroups.id })
      .from(categoryGroups)
      .where(
        and(
          eq(categoryGroups.id, pairing.categoryGroupId),
          eq(categoryGroups.planId, account.planId),
          eq(categoryGroups.kind, 'ordinary'),
        ),
      )
      .get()
    const position = group
      ? tx
          .select({ position: max(categories.position) })
          .from(categories)
          .where(eq(categories.categoryGroupId, group.id))
          .get()?.position
      : undefined
    categoryId = group
      ? tx
          .insert(categories)
          .values({
            categoryGroupId: group.id,
            name: pairing.name,
            position: (position ?? -1) + 1,
          })
          .returning({ id: categories.id })
          .get().id
      : undefined
  }
  if (!categoryId) throw new Error('That Category cannot pay this loan.')
  tx.update(accounts)
    .set({ pairedCategoryId: categoryId })
    .where(eq(accounts.id, account.id))
    .run()
}

// Lists the Categories a new loan can pay from: visible ordinary ones, marked
// when another loan already pays from them.
export function findLoanCategoryOptions({
  planId,
  ownerId,
}: {
  planId: string
  ownerId: string
}) {
  const rows = db
    .select({
      groupId: categoryGroups.id,
      groupName: categoryGroups.name,
      id: categories.id,
      name: categories.name,
      paired: sql<boolean>`${accounts.id} is not null`.mapWith(Boolean),
    })
    .from(categoryGroups)
    .innerJoin(plans, eq(categoryGroups.planId, plans.id))
    .leftJoin(
      categories,
      and(
        eq(categories.categoryGroupId, categoryGroups.id),
        eq(categories.kind, 'ordinary'),
        eq(categories.hidden, false),
      ),
    )
    .leftJoin(accounts, eq(accounts.pairedCategoryId, categories.id))
    .where(
      and(
        eq(plans.id, planId),
        canAccessPlan(ownerId),
        eq(categoryGroups.kind, 'ordinary'),
      ),
    )
    .orderBy(
      asc(categoryGroups.position),
      asc(categoryGroups.createdAt),
      asc(categories.position),
      asc(categories.createdAt),
    )
    .all()
  const groups = new Map<
    string,
    {
      id: string
      name: string
      categories: Array<{ id: string; name: string; paired: boolean }>
    }
  >()
  for (const row of rows) {
    const group = groups.get(row.groupId) ?? {
      id: row.groupId,
      name: row.groupName,
      categories: [],
    }
    groups.set(row.groupId, group)
    if (row.id && row.name)
      group.categories.push({ id: row.id, name: row.name, paired: row.paired })
  }
  return [...groups.values()]
}

// Pays a loan from a Category, or stops paying any loan from it. A loan pays
// from one Category and a Category pays one loan.
export function pairOwnedLoan({
  ownerId,
  categoryId,
  accountId,
}: {
  ownerId: string
  categoryId: string
  accountId: string | null
}) {
  return db.transaction(
    (tx) => {
      const category = tx
        .select({ planId: categoryGroups.planId })
        .from(categories)
        .innerJoin(
          categoryGroups,
          eq(categories.categoryGroupId, categoryGroups.id),
        )
        .innerJoin(plans, eq(categoryGroups.planId, plans.id))
        .where(
          and(
            eq(categories.id, categoryId),
            eq(categories.kind, 'ordinary'),
            canAccessPlan(ownerId),
          ),
        )
        .get()
      if (!category) return null
      const loan = accountId
        ? tx
            .select({ id: accounts.id, type: accounts.type })
            .from(accounts)
            .where(
              and(
                eq(accounts.id, accountId),
                eq(accounts.planId, category.planId),
                inArray(accounts.type, loanAccountTypes),
              ),
            )
            .get()
        : null
      if (accountId && !loan) return null
      tx.update(accounts)
        .set({ pairedCategoryId: null, updatedAt: new Date() })
        .where(eq(accounts.pairedCategoryId, categoryId))
        .run()
      if (loan) {
        tx.update(accounts)
          .set({ pairedCategoryId: categoryId, updatedAt: new Date() })
          .where(eq(accounts.id, loan.id))
          .run()
        // Uncategorized cash and card payments to the loan come out of the
        // Category from now on. Categorized ones keep their Category.
        const payingTypes = (
          Object.keys(accountTypeDetails) as Array<AccountType>
        ).filter((type) => paysLoan(type, loan.type))
        tx.update(transactions)
          .set({ categoryId, updatedAt: new Date() })
          .where(
            and(
              isNull(transactions.categoryId),
              sql`${transactions.transferId} in (select transfer_id from transactions where account_id = ${loan.id})`,
              ne(transactions.accountId, loan.id),
              inArray(
                transactions.accountId,
                tx
                  .select({ id: accounts.id })
                  .from(accounts)
                  .where(inArray(accounts.type, payingTypes)),
              ),
            ),
          )
          .run()
      }
      return { categoryId, accountId }
    },
    { behavior: 'immediate' },
  )
}
