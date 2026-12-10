import { z } from 'zod'

import { categoryNameSchema } from '#/features/categories/category.schemas'
import { transactionDateSchema } from '#/features/transactions/transaction.schemas'

export const accountTypes = [
  'checking',
  'savings',
  'cash',
  'credit_card',
  'line_of_credit',
  'mortgage',
  'auto_loan',
  'student_loan',
  'personal_loan',
  'medical_debt',
  'other_debt',
  'asset',
  'liability',
] as const

export const accountTypeSchema = z.enum(accountTypes)

export type AccountType = z.infer<typeof accountTypeSchema>

export const accountPlanIdSchema = z.object({
  planId: z.string().min(1),
})

export const listAccountsSchema = accountPlanIdSchema.extend({
  today: transactionDateSchema,
})

// Loan details: thousandths of a percent and milliunits, as YNAB stores them.
const loanDetails = {
  interestRate: z.number().int().min(0).max(100_000).nullable().optional(),
  minimumPayment: z.number().int().safe().positive().nullable().optional(),
}

// A new loan can pay from an existing Category or one created with it.
export const loanPairingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('existing'), categoryId: z.string().min(1) }),
  z.object({
    kind: z.literal('new'),
    name: categoryNameSchema,
    categoryGroupId: z.string().min(1),
  }),
])
export type LoanPairing = z.infer<typeof loanPairingSchema>

export const createAccountSchema = accountPlanIdSchema.extend({
  name: z.string().trim().min(1).max(80),
  type: accountTypeSchema,
  startingBalance: z.number().int().safe().optional(),
  timeZone: z.string().min(1).max(100).optional(),
  ...loanDetails,
  pairing: loanPairingSchema.optional(),
})

export const updateAccountSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  closed: z.boolean(),
  ...loanDetails,
})

export const pairLoanSchema = z.object({
  categoryId: z.string().min(1),
  accountId: z.string().min(1).nullable(),
})
