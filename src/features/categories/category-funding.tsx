import { parseISO } from 'date-fns'
import { useMoney } from '#/hooks/use-amount-privacy'
import { getDateTimeFormat } from '#/lib/intl-formats'
import { cn } from '#/lib/utils'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'
import type { Category } from './category-ordering'
import type { PlanCurrency } from './activity-cell'

type FundingCategory = Pick<
  Category,
  'name' | 'progress' | 'activity' | 'available' | 'target'
>
type Progress = NonNullable<Category['progress']>
type Tone = 'good' | 'due' | 'bad' | null

const toneClassNames = {
  good: 'text-emerald-700 dark:text-emerald-400',
  due: 'text-amber-700 dark:text-amber-400',
  bad: 'text-red-700 dark:text-red-400',
}

// Percent of the name cell over which neighboring fill colors blend.
const ease = 3

function neededLabel(
  category: FundingCategory,
  p: Progress,
  funded: number,
  money: (value: number) => string,
) {
  const balance = category.target?.behavior === 'Have a balance of'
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
      month: getDateTimeFormat(getLocale(), { month: 'long' }).format(deadline),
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

// Assigned and Activity already show the amounts, so the row names only the state.
function rowLabel(
  category: FundingCategory,
  p: Category['progress'],
  spent: number,
  funded: number,
  money: (value: number) => string,
): [Tone, string] {
  if (category.available < 0)
    return [
      'bad',
      m.categories_target_overspent_by({ amount: money(-category.available) }),
    ]
  if (p?.remaining)
    return [p.optional ? null : 'due', neededLabel(category, p, funded, money)]
  if (category.progress?.snoozed) return [null, m.targets_progress_snoozed()]
  if (p?.periodRemaining) return ['good', m.categories_target_on_track()]
  if (spent && !category.available)
    return [null, m.categories_target_fully_spent()]
  if (p) return ['good', m.categories_target_funded()]
  return [null, '']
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
  const balance = !!p && category.target?.behavior === 'Have a balance of'
  const total = balance
    ? Math.max(available, p.installmentAmount)
    : funded + Math.max(overspent, p?.periodRemaining ?? 0)
  // Balance targets show savings and overspending, not earlier spending.
  const shown: Array<[number, string]> = [
    [balance ? 0 : covered, 'spent'],
    [available, 'available'],
    [overspent, 'overspent'],
  ]
  const filled = shown.reduce((sum, [amount]) => sum + amount, 0)
  const due = Math.min(Math.max(0, total - filled), p?.underfunded ?? 0)
  const parts = [...shown, [due, 'due'] as [number, string]].filter(
    ([amount]) => amount > 0,
  )
  const of = (amount: number) => (total ? (100 * amount) / total : 0)
  const gradient = (suffix: string) => {
    const color = (name: string) => `var(--wash-${name}${suffix})`
    const stops = [`${color(parts[0][1])} 0%`]
    let at = 0
    parts.forEach(([amount, name], i) => {
      at += of(amount)
      const next = parts.at(i + 1)
      if (next) {
        const e = Math.min(ease, of(amount) / 2, of(next[0]) / 2)
        stops.push(`${color(name)} ${at - e}%`, `${color(next[1])} ${at + e}%`)
      } else if (at < 99.5) {
        stops.push(
          `${color(name)} ${Math.max(0, at - ease / 2)}%`,
          `transparent ${Math.min(100, at + ease / 2)}%`,
        )
      }
    })
    return `linear-gradient(in oklab to right, ${stops.join(', ')})`
  }
  const boundaries = p
    ? Array.from(
        { length: p.installments },
        (_, i) => Math.max(0, p.opening) + i * p.installmentAmount,
      ).filter((at) => at > 0 && at < total)
    : []
  const [tone, status] = rowLabel(category, p, spent, funded, money)
  return (
    <>
      {parts.length > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
        >
          <span
            className="absolute inset-0"
            style={{ backgroundImage: gradient('') }}
          />
          {!!due && (
            <span
              className="absolute inset-y-0 bg-[repeating-linear-gradient(-45deg,var(--wash-due-stripe)_0_5px,transparent_5px_10px)]"
              style={{
                left: `${of(filled)}%`,
                width: `${of(due)}%`,
                maskImage: `linear-gradient(to right, transparent, black ${Math.min(40, (100 * ease) / of(due))}%, black ${100 - Math.min(30, (50 * ease) / of(due))}%, transparent)`,
              }}
            />
          )}
          <span
            className="absolute inset-x-0 bottom-0 h-px"
            style={{ backgroundImage: gradient('-edge') }}
          />
          {boundaries.map((at) => (
            <span
              key={at}
              className="absolute inset-y-0 border-l border-dashed border-foreground/10"
              style={{ left: `${of(at)}%` }}
            />
          ))}
        </span>
      )}
      <span className="flex w-full min-w-0 flex-wrap items-baseline justify-between gap-x-2 text-left">
        <span className="max-w-full truncate" title={category.name}>
          {category.name}
        </span>
        {status && (
          <span
            className={cn(
              'min-w-0 whitespace-normal text-xs font-medium text-muted-foreground tabular-nums',
              tone && toneClassNames[tone],
            )}
          >
            {status}
          </span>
        )}
      </span>
    </>
  )
}
