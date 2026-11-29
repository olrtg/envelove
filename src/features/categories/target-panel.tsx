import { Fragment, useId, useState } from 'react'
import { X } from 'lucide-react'
import { useIsMobile } from '#/hooks/use-mobile'
import type { ReactNode } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { Field, FieldLabel, FieldGroup } from '#/components/ui/field'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '#/components/ui/sheet'
import { useMoney, useAmountsHidden } from '#/hooks/use-amount-privacy'
import {
  evaluateCurrencyToMilliunits,
  formatMilliunitsForInput,
} from '#/features/transactions/transaction-money'
import {
  addMonths,
  formatPlanMonth,
  lastDayOfMonth,
  monthOfDate,
} from '#/features/plans/plan-month'
import type { PlanMonth } from '#/features/plans/plan-month'
import { changeTarget } from './categories.functions'
import {
  targetBehaviorLabel,
  targetFrequencyLabel,
  targetKindLabel,
  targetSchema,
  targetSummary,
} from './category-target'
import type { CategoryTarget } from './category-target'
import type { TargetChange } from './category.schemas'
import type { Category } from './category-ordering'
import type { PlanCurrency } from './activity-cell'
import { getDateTimeFormat } from '#/lib/intl-formats'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'

// Weekday names follow the app language. 2023-01-01 was a Sunday.
function weekdayNames() {
  const format = getDateTimeFormat(getLocale(), {
    weekday: 'long',
    timeZone: 'UTC',
  })
  return Array.from({ length: 7 }, (_, i) =>
    format.format(new Date(Date.UTC(2023, 0, 1 + i))),
  )
}
const frequencies = ['Weekly', 'Monthly', 'Yearly', 'Custom'] as const
export function progressLabel(
  p: NonNullable<Category['progress']>,
  money: (value: number) => string,
) {
  if (p.snoozed) return m.targets_progress_snoozed()
  if (p.optional && p.remaining) return m.targets_progress_saving_over_time()
  return p.remaining
    ? m.targets_progress_underfunded({ amount: money(p.remaining) })
    : m.targets_progress_met()
}

export function TargetPanel({
  category,
  currency,
  month,
  today,
  onClose,
  onSaved,
  readyToAssign,
}: {
  category: Category
  currency: PlanCurrency
  month: PlanMonth
  today: string
  onClose: () => void
  onSaved: () => Promise<void>
  readyToAssign: number
}) {
  const save = useServerFn(changeTarget)
  const hidden = useAmountsHidden()
  const money = useMoney(currency)
  const mobile = useIsMobile()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { target, progress: p } = category
  const assignable = Math.max(0, Math.min(p?.underfunded ?? 0, readyToAssign))
  async function persist(change: TargetChange) {
    setBusy(true)
    setError('')
    try {
      await save({ data: { categoryId: category.id, change } })
      await onSaved()
      setEditing(false)
    } catch {
      setError(m.targets_save_failed())
    } finally {
      setBusy(false)
    }
  }
  const subtitle = m.targets_panel_subtitle({ month: formatPlanMonth(month) })
  const amounts: Array<[string, number]> = [
    [
      m.targets_left_over_from({
        month: formatPlanMonth(addMonths(month, -1), { month: 'long' }),
      }),
      category.carryover,
    ],
    [
      m.budget_assigned_in({
        month: formatPlanMonth(month, { month: 'long' }),
      }),
      category.assigned,
    ],
    [m.categories_activity(), category.activity],
  ]
  const body = (
    <div className="flex flex-col gap-5 px-4 pb-5">
      {!editing && (
        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {m.targets_balance_title()}
          </h3>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
            {amounts.map(([label, amount]) => (
              <Fragment key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right">{money(amount)}</dd>
              </Fragment>
            ))}
            <div className="col-span-2 my-1 border-t" />
            <dt className="font-medium">{m.categories_available()}</dt>
            <dd className="text-right font-semibold">
              {money(category.available)}
            </dd>
          </dl>
        </section>
      )}
      {editing && !hidden ? (
        <TargetEditor
          target={target}
          month={month}
          today={today}
          currency={currency}
          busy={busy}
          onSave={(t) => void persist({ target: t })}
          onCancel={() => setEditing(false)}
        />
      ) : !target ? (
        <>
          <p className="text-muted-foreground">{m.targets_empty()}</p>
          <Button disabled={hidden} onClick={() => setEditing(true)}>
            {m.targets_create()}
          </Button>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {targetKindLabel(target.frequency)}
            </p>
            <h3 className="font-heading text-xl font-semibold">
              {targetSummary(target.behavior, money(target.amount))}
            </h3>
            <p className="text-muted-foreground">
              {target.frequency === 'Weekly'
                ? m.targets_schedule_every_weekday({
                    weekday: weekdayNames()[target.day],
                  })
                : target.frequency === 'Monthly'
                  ? target.day
                    ? m.targets_schedule_monthly_day({ day: target.day })
                    : m.targets_schedule_monthly_last_day()
                  : target.due
                    ? target.repeatMonths
                      ? m.targets_schedule_by_date_repeating({
                          date: p?.due ?? target.due,
                          count: target.repeatMonths,
                        })
                      : m.targets_schedule_by_date({
                          date: p?.due ?? target.due,
                        })
                    : m.targets_schedule_no_due_date()}
            </p>
          </div>
          {p ? (
            <>
              <div className="flex flex-col gap-2">
                <strong>{progressLabel(p, money)}</strong>
                {!p.snoozed && (
                  <progress
                    aria-label={m.targets_progress_bar_label()}
                    className="h-2 w-full accent-primary"
                    max={1}
                    value={
                      p.monthly ? Math.max(0, 1 - p.remaining / p.monthly) : 1
                    }
                  />
                )}
              </div>
              <dl className="grid grid-cols-[1fr_auto] gap-2">
                <dt>{m.targets_this_month()}</dt>
                <dd>{money(p.monthly)}</dd>
                <dt>{m.targets_assigned()}</dt>
                <dd>{money(category.assigned)}</dd>
                {!p.snoozed && (
                  <>
                    <dt>{m.targets_to_go()}</dt>
                    <dd>{money(p.remaining)}</dd>
                  </>
                )}
              </dl>
              {p.underfunded > 0 && (
                <Button
                  disabled={hidden || busy || !assignable}
                  onClick={() => void persist({ month, today, fund: true })}
                >
                  {assignable
                    ? m.targets_assign_amount({ amount: money(assignable) })
                    : m.targets_no_money_ready()}
                </Button>
              )}
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => void persist({ month, snooze: !p.snoozed })}
              >
                {p.snoozed ? m.targets_unsnooze() : m.targets_snooze()}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">{m.targets_inactive()}</p>
          )}
          <div className="flex justify-between">
            <Button
              variant="outline"
              disabled={hidden || busy}
              onClick={() => setEditing(true)}
            >
              {m.targets_edit()}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void persist({ target: null })}
            >
              {m.targets_delete()}
            </Button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  )
  if (mobile)
    return (
      <Sheet
        open
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <SheetContent className="overflow-y-auto data-[side=right]:w-[min(100%,24rem)]">
          <SheetHeader>
            <SheetDescription>{subtitle}</SheetDescription>
            <SheetTitle>{category.name}</SheetTitle>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    )
  return (
    <aside
      aria-label={m.targets_panel_label()}
      className="sticky top-0 flex max-h-screen w-72 shrink-0 flex-col gap-4 overflow-y-auto border-l bg-background text-sm xl:w-80"
    >
      <header className="flex items-start justify-between gap-2 border-b p-4">
        <div>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
          <h2 className="mt-1 font-heading text-lg font-semibold">
            {category.name}
          </h2>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={m.targets_close()}
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      {body}
    </aside>
  )
}

function Choice({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string | number
  onChange: (v: string) => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={String(value)} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>{children}</SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

function TargetEditor({
  target,
  month,
  today,
  currency,
  busy,
  onSave,
  onCancel,
}: {
  target: CategoryTarget | null
  month: PlanMonth
  today: string
  currency: PlanCurrency
  busy: boolean
  onSave: (t: CategoryTarget) => void
  onCancel: () => void
}) {
  const start =
    target?.start ?? (monthOfDate(today) === month ? today : `${month}-01`)
  const [frequency, setFrequency] = useState<CategoryTarget['frequency']>(
    target?.frequency ?? 'Monthly',
  )
  const [behavior, setBehavior] = useState<CategoryTarget['behavior']>(
    target?.behavior ?? 'Set aside',
  )
  const [amount, setAmount] = useState(
    target
      ? formatMilliunitsForInput(
          target.amount,
          currency.countryCode,
          currency.currencyCode,
        )
      : '',
  )
  const [day, setDay] = useState(target?.day ?? 0)
  const [date, setDate] = useState(target?.due ?? lastDayOfMonth(month))
  const [dated, setDated] = useState(target ? !!target.due : false)
  const [repeat, setRepeat] = useState(Boolean(target?.repeatMonths))
  const [unit, setUnit] = useState((target?.repeatMonths ?? 0) >= 12 ? 12 : 1)
  const [interval, setInterval] = useState(
    (target?.repeatMonths ?? 0) / unit || 1,
  )
  const [error, setError] = useState('')
  const long = frequency === 'Yearly' || frequency === 'Custom'
  const balance = behavior === 'Have a balance of'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const result = targetSchema.safeParse({
          frequency,
          behavior,
          start,
          amount: evaluateCurrencyToMilliunits(
            amount,
            currency.countryCode,
            currency.currencyCode,
          ),
          day,
          due: long && (!balance || dated) ? date : null,
          repeatMonths:
            frequency === 'Yearly'
              ? 12
              : frequency === 'Custom' && repeat && !balance
                ? interval * unit
                : 0,
        })
        if (!result.success) {
          setError(m.targets_invalid_input())
          return
        }
        onSave(result.data)
      }}
    >
      <FieldGroup>
        <Choice
          label={m.targets_frequency_label()}
          value={frequency}
          onChange={(v) => {
            const next = frequencies.find((f) => f === v)!
            setFrequency(next)
            setDay(0)
            if (next !== 'Custom' && balance) setBehavior('Set aside')
          }}
        >
          {frequencies.map((f) => (
            <SelectItem key={f} value={f}>
              {targetFrequencyLabel(f)}
            </SelectItem>
          ))}
        </Choice>
        <Field>
          <FieldLabel htmlFor="target-amount">
            {m.targets_amount_label({ currency: currency.currencyCode })}
          </FieldLabel>
          <Input
            id="target-amount"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Choice
          label={m.targets_behavior_label()}
          value={behavior}
          onChange={(v) => setBehavior(v as CategoryTarget['behavior'])}
        >
          <SelectItem value="Set aside">
            {targetBehaviorLabel('Set aside')}
          </SelectItem>
          <SelectItem value="Fill up to">
            {targetBehaviorLabel('Fill up to')}
          </SelectItem>
          {frequency === 'Custom' && (
            <SelectItem value="Have a balance of">
              {targetBehaviorLabel('Have a balance of')}
            </SelectItem>
          )}
        </Choice>
        {frequency === 'Weekly' && (
          <Choice
            label={m.targets_every_label()}
            value={day}
            onChange={(v) => setDay(Number(v))}
          >
            {weekdayNames().map((d, i) => (
              <SelectItem key={d} value={String(i)}>
                {d}
              </SelectItem>
            ))}
          </Choice>
        )}
        {frequency === 'Monthly' && (
          <Choice
            label={m.targets_by_label()}
            value={day}
            onChange={(v) => setDay(Number(v))}
          >
            <SelectItem value="0">{m.targets_last_day_option()}</SelectItem>
            {Array.from({ length: 31 }, (_, i) => (
              <SelectItem value={String(i + 1)} key={i}>
                {m.targets_day_option({ day: i + 1 })}
              </SelectItem>
            ))}
          </Choice>
        )}
        {balance && (
          <FieldLabel>
            <input
              type="checkbox"
              checked={dated}
              onChange={(e) => setDated(e.target.checked)}
            />{' '}
            {m.targets_due_by_date()}
          </FieldLabel>
        )}
        {long && (!balance || dated) && (
          <Field>
            <FieldLabel htmlFor="target-due">{m.targets_due_on()}</FieldLabel>
            <Input
              type="date"
              id="target-due"
              value={date}
              required
              min={`${start.slice(0, 7)}-01`}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        )}
        {frequency === 'Custom' && !balance && (
          <>
            <FieldLabel>
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => setRepeat(e.target.checked)}
              />{' '}
              {m.targets_repeat()}
            </FieldLabel>
            {repeat && (
              <div className="flex gap-2">
                <Choice
                  label={m.targets_every_label()}
                  value={interval}
                  onChange={(v) => setInterval(Number(v))}
                >
                  {Array.from({ length: 11 }, (_, i) => (
                    <SelectItem key={i} value={String(i + 1)}>
                      {i + 1}
                    </SelectItem>
                  ))}
                </Choice>
                <Choice
                  label={m.targets_unit_label()}
                  value={unit}
                  onChange={(v) => setUnit(Number(v))}
                >
                  <SelectItem value="1">{m.targets_unit_months()}</SelectItem>
                  <SelectItem value="12">{m.targets_unit_years()}</SelectItem>
                </Choice>
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            disabled={busy}
            variant="outline"
            onClick={onCancel}
          >
            {m.common_cancel()}
          </Button>
          <Button disabled={busy} type="submit">
            {m.targets_save()}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
