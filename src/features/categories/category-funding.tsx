import { parseISO } from 'date-fns'
import { useMoney } from '#/hooks/use-amount-privacy'
import { getDateTimeFormat } from '#/lib/intl-formats'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'
import type { Category } from './category-ordering'
import type { PlanCurrency } from './activity-cell'

type FundingCategory = Pick<
  Category,
  'name' | 'progress' | 'activity' | 'available' | 'target'
>

function rowLabel(
  category: FundingCategory,
  p: Category['progress'],
  spent: number,
  funded: number,
  money: (value: number) => string,
) {
  if (category.available < 0)
    return m.categories_target_overspent({
      spent: money(spent),
      funded: money(funded),
    })
  const balance = p && category.target?.behavior === 'Have a balance of'
  if (p?.remaining) {
    const more =
      (balance ? category.available : funded) > 0 ||
      category.target?.behavior === 'Set aside'
    const amount = money(p.remaining)
    if (p.optional)
      return more
        ? m.categories_target_more_needed_eventually({ amount })
        : m.categories_target_needed_eventually({ amount })
    if (p.deadline) {
      const deadline = parseISO(p.deadline)
      const day = m.categories_target_day({ day: deadline.getDate() })
      if (!p.due)
        return more
          ? m.categories_target_more_needed_by_day({ amount, day })
          : m.categories_target_needed_by_day({ amount, day })
      const date = m.categories_target_date({
        month: getDateTimeFormat(getLocale(), { month: 'long' }).format(
          deadline,
        ),
        day,
      })
      return more
        ? m.categories_target_more_needed_by_date({ amount, date })
        : m.categories_target_needed_by_date({ amount, date })
    }
    return more
      ? m.categories_target_more_needed_this_month({ amount })
      : m.categories_target_needed_this_month({ amount })
  }
  const status = p
    ? p.periodRemaining
      ? m.categories_target_on_track()
      : m.categories_target_funded()
    : ''
  if (balance || !spent) return status
  if (!category.available) return m.categories_target_fully_spent()
  const amounts = { spent: money(spent), funded: money(funded) }
  return status
    ? m.categories_target_status_spent({ status, ...amounts })
    : m.categories_target_spent(amounts)
}

function installmentBoundaries(p: Category['progress'], total: number) {
  if (!p) return []
  const opening = Math.max(0, p.opening)
  return Array.from(
    { length: p.installments },
    (_, i) => opening + i * p.installmentAmount,
  ).filter((at) => at > 0 && at < total)
}

export function CategoryFunding({
  category,
  currency,
}: {
  category: FundingCategory
  currency: PlanCurrency
}) {
  const money = useMoney(currency)
  const p = category.progress?.snoozed ? null : category.progress
  const spent = Math.max(0, (p?.earlierSpending ?? 0) - category.activity)
  const overspent = Math.max(0, -category.available)
  const available = Math.max(0, category.available)
  const covered = Math.max(0, spent - overspent)
  const funded = covered + available
  const balanceTarget = category.target?.behavior === 'Have a balance of' && p
  const total = balanceTarget
    ? Math.max(available, balanceTarget.installmentAmount)
    : funded + Math.max(overspent, p?.periodRemaining ?? 0)
  const percent = (amount: number) => `${total ? (100 * amount) / total : 0}%`
  const label = rowLabel(category, p, spent, funded, money)
  return (
    <>
      <span className="flex w-full min-w-0 flex-wrap items-baseline justify-between gap-x-2 text-left">
        <span className="max-w-full truncate">{category.name}</span>
        {label && (
          <span className="min-w-0 whitespace-normal text-xs font-normal text-muted-foreground">
            {label}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="relative my-0.5 flex h-1 w-full overflow-hidden rounded-full bg-(--funding-track)"
        style={{
          color: p?.underfunded
            ? 'var(--funding-needed)'
            : 'var(--funding-available)',
        }}
      >
        {!balanceTarget && !!covered && (
          <span
            className="border-y border-current"
            style={{
              width: percent(covered),
              backgroundColor: p?.underfunded
                ? 'var(--funding-needed-spent)'
                : 'var(--funding-spent)',
            }}
          />
        )}
        {!!available && (
          <span className="bg-current" style={{ width: percent(available) }} />
        )}
        {!balanceTarget && !!overspent && (
          <span
            className="bg-(--funding-overspent)"
            style={{ width: percent(overspent) }}
          />
        )}
        {installmentBoundaries(p, total).map((at) => (
          <span
            key={at}
            className="absolute inset-y-0 w-0.5 bg-background"
            style={{ left: percent(at) }}
          />
        ))}
      </span>
    </>
  )
}
