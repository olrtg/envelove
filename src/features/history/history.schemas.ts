import { z } from 'zod'

import type { CountryCode, CurrencyCode } from '#/lib/country-profiles'

export const requestSchema = z.object({
  requestId: z.nanoid(),
  tabId: z.nanoid(),
})
export function historyInput<T extends z.ZodType>(value: T) {
  return requestSchema.extend({ value })
}
export const reverseSchema = requestSchema.extend({
  receiptId: z.nanoid(),
  generation: z.number().int().nonnegative(),
  direction: z.enum(['undo', 'redo']),
})
// What a receipt did, stored as data so each viewer reads it in their own
// language. Amounts are milliunits in the Plan's currency.
export type HistorySummary =
  | { kind: 'combinePayees'; count: number; name: string }
  | { kind: 'bulkTransactions'; count: number; deleted: boolean }
  | {
      kind: 'action'
      action: string
      names: string[]
      money?: { countryCode: CountryCode; currencyCode: CurrencyCode }
      assignments?: { before: number; after: number; month: string }[]
    }
export type HistoryReceipt = {
  id: string
  planId: string
  summary?: HistorySummary
  description?: string // English text kept by receipts saved before summary.
  generation: number
  payees?: boolean // Return to Manage Payees after a combine.
  accountId?: string | null // null opens All Accounts; absent opens the Plan.
  month?: string
}
