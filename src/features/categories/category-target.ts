import { z } from 'zod'
import {
  addMonths,
  lastDayOfMonth,
  monthOfDate,
} from '#/features/plans/plan-month'
import type { PlanMonth } from '#/features/plans/plan-month'
import { transactionDateSchema } from '#/features/transactions/transaction.schemas'
import { m } from '#/paraglide/messages'

export const targetSchema = z
  .object({
    amount: z.number().int().safe().positive(),
    start: transactionDateSchema,
    frequency: z.enum(['Weekly', 'Monthly', 'Yearly', 'Custom']),
    behavior: z.enum(['Set aside', 'Fill up to', 'Have a balance of']),
    day: z.number().int().min(0).max(31), // Sunday = 0 for weekly, last day = 0 for monthly
    due: transactionDateSchema.nullable(),
    repeatMonths: z.number().int().min(0).max(132),
  })
  .refine(
    (t) => {
      if (
        t.behavior === 'Have a balance of' &&
        (t.frequency !== 'Custom' || t.repeatMonths !== 0)
      )
        return false
      if (t.frequency === 'Weekly' && t.day > 6) return false
      if (t.frequency === 'Weekly' || t.frequency === 'Monthly')
        return t.due === null && t.repeatMonths === 0
      if (!t.due) return t.behavior === 'Have a balance of'
      return (
        monthOfDate(t.due) >= monthOfDate(t.start) &&
        (t.frequency === 'Yearly'
          ? t.repeatMonths === 12
          : t.repeatMonths <= 11 || t.repeatMonths % 12 === 0)
      )
    },
    { error: () => m.targets_invalid_schedule() },
  )

export type CategoryTarget = z.infer<typeof targetSchema>

// Stored frequencies and behaviors stay English; these label them for display.
export function targetFrequencyLabel(frequency: CategoryTarget['frequency']) {
  switch (frequency) {
    case 'Weekly':
      return m.targets_frequency_weekly()
    case 'Monthly':
      return m.targets_frequency_monthly()
    case 'Yearly':
      return m.targets_frequency_yearly()
    case 'Custom':
      return m.targets_frequency_custom()
  }
}

export function targetKindLabel(frequency: CategoryTarget['frequency']) {
  switch (frequency) {
    case 'Weekly':
      return m.targets_kind_weekly()
    case 'Monthly':
      return m.targets_kind_monthly()
    case 'Yearly':
      return m.targets_kind_yearly()
    case 'Custom':
      return m.targets_kind_custom()
  }
}

export function targetBehaviorLabel(behavior: CategoryTarget['behavior']) {
  switch (behavior) {
    case 'Set aside':
      return m.targets_behavior_set_aside()
    case 'Fill up to':
      return m.targets_behavior_fill_up_to()
    case 'Have a balance of':
      return m.targets_behavior_have_balance()
  }
}

export function targetSummary(
  behavior: CategoryTarget['behavior'],
  amount: string,
) {
  switch (behavior) {
    case 'Set aside':
      return m.targets_summary_set_aside({ amount })
    case 'Fill up to':
      return m.targets_summary_fill_up_to({ amount })
    case 'Have a balance of':
      return m.targets_summary_have_balance({ amount })
  }
}

type MonthAmounts = { assigned: number; carryover: number; available: number }

export function targetProgress(
  t: CategoryTarget,
  month: PlanMonth,
  today: string,
  history: ReadonlyMap<PlanMonth, MonthAmounts>,
  step: number,
  snoozed: boolean,
) {
  if (month < monthOfDate(t.start)) return null
  const current = history.get(month)
  const assigned = current?.assigned ?? 0
  let total = t.amount
  let start = month
  let monthsLeft = 1
  let due = t.due
  if (t.frequency === 'Weekly') {
    const first = month === monthOfDate(t.start) ? t.start : `${month}-01`
    const weekday = new Date(`${first}T00:00:00Z`).getUTCDay()
    const days =
      Number(lastDayOfMonth(month).slice(-2)) - Number(first.slice(-2))
    total *= 1 + Math.floor((days - ((7 + t.day - weekday) % 7)) / 7)
  } else if (t.due) {
    let end = monthOfDate(t.due)
    start = monthOfDate(t.start)
    if (month > end) {
      if (!t.repeatMonths) return null
      const periods = Math.ceil(monthDistance(end, month) / t.repeatMonths)
      end = addMonths(end, periods * t.repeatMonths)
      start = addMonths(end, 1 - t.repeatMonths)
      const day = Math.min(
        Number(t.due.slice(-2)),
        Number(lastDayOfMonth(end).slice(-2)),
      )
      due = `${end}-${String(day).padStart(2, '0')}`
    }
    monthsLeft = monthDistance(month, end) + 1
  }
  let prior = 0
  if (t.behavior === 'Have a balance of') {
    prior = (current?.available ?? 0) - assigned
  } else {
    if (t.behavior === 'Fill up to' && start <= monthOfDate(today))
      prior = history.get(start)?.carryover ?? 0
    for (const [key, b] of history)
      if (key >= start && key < month) prior += b.assigned
  }
  const needed = Math.max(0, total - prior)
  const monthly = Math.ceil(needed / monthsLeft / step) * step
  const optional = t.behavior === 'Have a balance of' && !t.due
  // The row shows the whole target period; the inspector asks only for this month.
  let earlierSpending = 0
  for (const [key, b] of history)
    if (key >= start && key < month)
      earlierSpending += b.carryover + b.assigned - b.available
  const lastDay = Number(lastDayOfMonth(month).slice(-2))
  return {
    earlierSpending,
    periodRemaining: Math.max(0, needed - assigned),
    installments: t.frequency === 'Weekly' ? total / t.amount : 1,
    installmentAmount: t.amount,
    opening:
      t.behavior === 'Set aside' ? (history.get(start)?.carryover ?? 0) : 0,
    deadline:
      t.frequency === 'Monthly'
        ? `${month}-${String(Math.min(t.day || lastDay, lastDay)).padStart(2, '0')}`
        : due && monthOfDate(due) === month
          ? due
          : null,
    monthly,
    due,
    assigned,
    remaining: Math.max(0, monthly - assigned),
    underfunded: snoozed || optional ? 0 : Math.max(0, monthly - assigned),
    optional,
    snoozed,
  }
}

function monthDistance(from: PlanMonth, to: PlanMonth) {
  return (
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5)) -
    Number(from.slice(5))
  )
}
