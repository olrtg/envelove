import { useState } from 'react'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '#/components/ui/dialog'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '#/components/ui/popover'
import {
  addMonths,
  formatPlanMonth,
  monthOfDate,
  parsePlanMonth,
  planMonthOf,
} from '#/features/plans/plan-month'
import { useMoney } from '#/hooks/use-amount-privacy'
import { BalanceChart, seriesColor, SpendingRing } from './report-charts'
import {
  getNetWorth,
  getSpendingTotals,
  getSpendingRows,
} from './reports.functions'
import type { getReportWorkspace } from './reports.functions'
import { m } from '#/paraglide/messages'

function MultiFilter({
  allLabel,
  countLabel,
  options,
  excluded,
  setExcluded,
}: {
  allLabel: string
  countLabel: (count: number) => string
  options: Array<{ id: string; name: string }>
  excluded: Array<string>
  setExcluded: (ids: Array<string>) => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          {excluded.length
            ? countLabel(options.length - excluded.length)
            : allLabel}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 overflow-auto">
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            setExcluded(excluded.length ? [] : options.map((o) => o.id))
          }
        >
          {excluded.length ? m.reports_select_all() : m.reports_deselect_all()}
        </Button>
        {options.map((o) => (
          <label key={o.id} className="flex items-center gap-2 px-2 py-1">
            <input
              type="checkbox"
              checked={!excluded.includes(o.id)}
              onChange={() =>
                setExcluded(
                  excluded.includes(o.id)
                    ? excluded.filter((id) => id !== o.id)
                    : [...excluded, o.id],
                )
              }
            />
            {o.name}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  )
}

export function Reflect({
  workspace,
}: {
  workspace: Awaited<ReturnType<typeof getReportWorkspace>>
}) {
  const { accounts, categories, plan, today } = workspace
  // The route already carries the initial chart. Keep subsequent interactive
  // results local to this report rather than dehydrating the query cache.
  const [client] = useState(() => new QueryClient())
  const current = monthOfDate(today)
  const [report, setReport] = useState<'spending' | 'netWorth'>('spending'),
    spending = report === 'spending'
  const [preset, setPreset] = useState('6'),
    [customFrom, setFrom] = useState(addMonths(current, -5)),
    [customTo, setTo] = useState(current)
  const presets = [
    ['1', m.reports_range_this_month()],
    ['3', m.reports_range_last_months({ count: 3 })],
    ['6', m.reports_range_last_months({ count: 6 })],
    ['12', m.reports_range_last_months({ count: 12 })],
    ['ytd', m.reports_range_year_to_date()],
    ['lastYear', m.reports_range_last_year()],
    ['all', m.reports_range_all()],
    ['custom', m.reports_range_custom()],
  ]
  const first =
    workspace.first && workspace.first < today ? workspace.first : today
  const january = planMonthOf(Number(current.slice(0, 4)), 1)
  const ranges = new Map([
    ['custom', [customFrom, customTo]],
    ['all', [monthOfDate(first), current]],
    ['ytd', [january, current]],
    ['lastYear', [addMonths(january, -12), addMonths(january, -1)]],
  ])
  const [from, to] = ranges.get(preset) ?? [
    addMonths(current, 1 - Number(preset)),
    current,
  ]
  const [excludedAccounts, setAccounts] = useState<Array<string>>([]),
    [excludedCategories, setCategories] = useState<Array<string>>([])
  const [byGroup, setByGroup] = useState(false),
    [detail, setDetail] = useState<string | null>(null)
  const period = { planId: plan.id, from, to, today, excludedAccounts }
  const filters = { ...period, byGroup, excludedCategories }
  const initial =
    from === addMonths(current, -5) &&
    to === current &&
    !byGroup &&
    !excludedAccounts.length &&
    !excludedCategories.length
  const spendingQuery = useQuery(
    {
      queryKey: ['spending-totals', filters],
      queryFn: () => getSpendingTotals({ data: filters }),
      enabled: spending && !initial,
    },
    client,
  )
  const worthQuery = useQuery(
    {
      queryKey: ['net-worth', period],
      queryFn: () => getNetWorth({ data: period }),
      enabled: !spending,
    },
    client,
  )
  const buckets = initial ? workspace.buckets : (spendingQuery.data ?? [])
  const slices = buckets.filter((b) => b.value > 0),
    total = slices.reduce((sum, b) => sum + b.value, 0),
    selected = buckets.find((b) => b.id === detail)
  const rows = useQuery(
    {
      queryKey: ['spending-rows', filters, detail],
      queryFn: () =>
        getSpendingRows({ data: { ...filters, bucketId: detail! } }),
      enabled: spending && !!selected,
    },
    client,
  )
  const balances = worthQuery.data ?? []
  const active = spending ? spendingQuery : worthQuery
  const money = useMoney(plan)
  const range =
    from === to
      ? formatPlanMonth(from)
      : `${formatPlanMonth(from)} – ${formatPlanMonth(to)}`
  return (
    <main className="min-w-0 flex-1">
      <header className="border-b px-4 py-4 md:pl-14 md:pr-24">
        <h1 className="font-heading text-xl font-semibold">
          {m.reports_title()}
        </h1>
      </header>
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
        <nav
          aria-label={m.reports_nav_label()}
          className="flex gap-1 self-start rounded-lg bg-muted p-1"
        >
          {(
            [
              ['spending', m.reports_spending_breakdown()],
              ['netWorth', m.reports_net_worth_report()],
            ] as const
          ).map(([r, label]) => (
            <Button
              key={r}
              size="sm"
              variant={r === report ? 'default' : 'ghost'}
              aria-pressed={r === report}
              onClick={() => setReport(r)}
            >
              {label}
            </Button>
          ))}
        </nav>
        <div>
          <h2 className="font-heading text-3xl font-semibold tracking-tight">
            {spending
              ? m.reports_spending_breakdown()
              : m.reports_net_worth_report()}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {spending
              ? m.reports_spending_description()
              : m.reports_net_worth_description()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={preset} onValueChange={setPreset}>
            <SelectTrigger
              aria-label={m.reports_date_range()}
              size="sm"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {/* Radix leaves the value empty until hydration. */}
              <SelectValue>
                {presets.find(([value]) => value === preset)?.[1]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              <SelectGroup>
                {presets.map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {preset === 'custom' && (
            <>
              {(
                [
                  ['from', m.reports_from(), customFrom],
                  ['through', m.reports_through(), customTo],
                ] as const
              ).map(([field, label, value]) => (
                <label
                  key={field}
                  className="flex items-center gap-2 text-sm text-muted-foreground"
                >
                  {label}
                  <Input
                    type="month"
                    className="h-7 w-auto text-foreground"
                    max={current}
                    value={value}
                    onChange={(e) => {
                      const month = parsePlanMonth(e.target.value)
                      if (!month || month > current || month < '1900-01') return
                      if (field === 'from') {
                        setFrom(month)
                        if (month > customTo) setTo(month)
                      } else {
                        setTo(month)
                        if (month < customFrom) setFrom(month)
                      }
                    }}
                  />
                </label>
              ))}
            </>
          )}
          <MultiFilter
            allLabel={m.reports_all_accounts()}
            countLabel={(count) => m.reports_account_count({ count })}
            options={accounts}
            excluded={excludedAccounts}
            setExcluded={setAccounts}
          />
          {spending && (
            <MultiFilter
              allLabel={m.reports_all_categories()}
              countLabel={(count) => m.reports_category_count({ count })}
              options={categories}
              excluded={excludedCategories}
              setExcluded={setCategories}
            />
          )}
        </div>
        {!(spending && initial) && !active.data ? (
          <p role="status">
            {active.isError ? m.reports_load_failed() : m.reports_loading()}{' '}
            {active.isError && (
              <Button variant="link" onClick={() => active.refetch()}>
                {m.reports_retry()}
              </Button>
            )}
          </p>
        ) : spending ? (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
            <section className="rounded-xl border p-5">
              <p className="mb-5 text-sm text-muted-foreground">{range}</p>
              {slices.length ? (
                <SpendingRing
                  items={slices}
                  label={money(total)}
                  onSelect={setDetail}
                />
              ) : (
                <div>
                  <p className="text-sm text-muted-foreground">
                    {m.reports_total_spending()}
                  </p>
                  <p className="font-heading text-2xl font-semibold">
                    {money(0)}
                  </p>
                </div>
              )}
            </section>
            <section className="rounded-xl border p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-lg font-semibold">
                  {byGroup
                    ? m.reports_spending_by_group()
                    : m.reports_spending_by_category()}
                </h3>
                <Select
                  value={byGroup ? 'groups' : 'categories'}
                  onValueChange={(value) => setByGroup(value === 'groups')}
                >
                  <SelectTrigger
                    aria-label={m.reports_group_by_label()}
                    size="sm"
                  >
                    <SelectValue>
                      {byGroup
                        ? m.reports_group_by_groups()
                        : m.reports_group_by_categories()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent position="popper" align="end">
                    <SelectGroup>
                      <SelectItem value="categories">
                        {m.reports_group_by_categories()}
                      </SelectItem>
                      <SelectItem value="groups">
                        {m.reports_group_by_groups()}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              {!buckets.length && (
                <p className="py-6 text-sm text-muted-foreground">
                  {m.reports_no_spending()}
                </p>
              )}
              {buckets.map((b, i) => (
                <div key={b.id}>
                  {b.value < 0 && (i === 0 || buckets[i - 1].value >= 0) ? (
                    <h4 className="my-3 text-sm font-semibold">
                      {m.reports_positive_inflows()}
                    </h4>
                  ) : null}
                  <button
                    className="flex w-full flex-col gap-1.5 rounded-md p-2 text-left hover:bg-muted"
                    onClick={() => setDetail(b.id)}
                  >
                    <span className="flex w-full items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                        {b.name}
                      </span>
                      {b.value > 0 && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {Math.round((100 * b.value) / total)}%
                        </span>
                      )}
                      <span className="shrink-0 whitespace-nowrap tabular-nums">
                        {money(Math.abs(b.value))}
                      </span>
                      <ChevronRight className="shrink-0" size={14} />
                    </span>
                    {b.value > 0 && (
                      <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            background: seriesColor(i),
                            width: `${(100 * b.value) / total}%`,
                          }}
                        />
                      </span>
                    )}
                  </button>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <section className="rounded-xl border p-4 md:p-6">
            <p className="text-sm text-muted-foreground">
              {m.reports_net_worth_in_month({ month: formatPlanMonth(to) })}
            </p>
            <p className="my-1 font-heading text-3xl font-semibold">
              {money(balances.at(-1)?.net ?? 0)}
            </p>
            <BalanceChart points={balances} format={money} />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{formatPlanMonth(from)}</span>
              <span>{formatPlanMonth(to)}</span>
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-right text-xs tabular-nums sm:text-sm">
                <caption className="sr-only">
                  {m.reports_month_end_balances()}
                </caption>
                <thead>
                  <tr>
                    {[
                      m.reports_column_month(),
                      m.reports_assets(),
                      m.reports_debts(),
                      m.reports_net_worth(),
                    ].map((h) => (
                      <th
                        key={h}
                        className="px-0.5 py-2 first:text-left sm:px-2"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {balances
                    .slice()
                    .reverse()
                    .map((p) => (
                      <tr className="border-t" key={p.month}>
                        <th className="px-0.5 py-2 text-left font-normal sm:px-2">
                          {formatPlanMonth(p.month)}
                        </th>
                        {[p.assets, -p.debts || 0, p.net].map((n, i) => (
                          <td key={i} className="px-0.5 sm:px-2">
                            {money(n)}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setDetail(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
            <DialogDescription>
              {m.reports_detail_description({
                range,
                count: selected?.count ?? 0,
              })}
            </DialogDescription>
          </DialogHeader>
          {!rows.data && (
            <p role="status">
              {rows.isError
                ? m.reports_transactions_load_failed()
                : m.reports_transactions_loading()}{' '}
              {rows.isError && (
                <Button variant="link" onClick={() => rows.refetch()}>
                  {m.reports_retry()}
                </Button>
              )}
            </p>
          )}
          <ul className="max-h-[55vh] overflow-auto">
            {rows.data?.map((r) => (
              <li
                className="flex items-center justify-between gap-3 border-t py-2 text-sm"
                key={r.id}
              >
                <div>
                  <div className="font-medium">
                    {r.payeeName || r.memo || m.reports_transaction_fallback()}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {r.date} ·{' '}
                    <Link
                      to="/plans/$planId/accounts/$accountId"
                      params={{ planId: plan.id, accountId: r.accountId }}
                      className="underline"
                    >
                      {accounts.find((a) => a.id === r.accountId)?.name}
                    </Link>
                  </span>
                </div>
                <span className="tabular-nums">{money(r.amount)}</span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </main>
  )
}
