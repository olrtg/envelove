import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'

import { SearchableSelect } from '#/components/searchable-select'
import type { SearchableSelectGroup } from '#/components/searchable-select'
import { Button } from '#/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '#/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { Spinner } from '#/components/ui/spinner'
import type { PlanCurrency } from '#/features/categories/activity-cell'
import { formatPlanMonth } from '#/features/plans/plan-month'
import type { PlanMonth } from '#/features/plans/plan-month'
import {
  evaluateCurrencyToMilliunits,
  formatMilliunitsForInput,
} from '#/features/transactions/transaction-money'
import { formatCurrencyForCountry } from '#/lib/country-profiles'
import { m } from '#/paraglide/messages'

import { getMoneyMoveOptions, moveMoney } from './budget.functions'

const planRoute = getRouteApi('/_authenticated/plans/$planId/')
const readyToAssignValue = 'ready-to-assign'

type MoneyMoveTarget = {
  categoryId: string | null
  name: string
  available: number
}

export function MoneyMovePopover({
  children,
  currency,
  onMoved,
  target,
}: {
  children: ReactNode
  currency: PlanCurrency
  onMoved: () => void
  target: MoneyMoveTarget
}) {
  const [open, setOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!isSaving) setOpen(next)
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={m.budget_manage_money({ name: target.name })}
        className="w-[min(22rem,calc(100vw-2rem))] gap-4 p-4"
        onCloseAutoFocus={(event) => {
          // A new control may have focus before this popover finishes closing.
          if (document.activeElement !== document.body) event.preventDefault()
        }}
      >
        {open && (
          <MoneyMoveForm
            currency={currency}
            isSaving={isSaving}
            onClose={() => setOpen(false)}
            onMoved={onMoved}
            setIsSaving={setIsSaving}
            target={target}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

function MoneyMoveForm({
  currency,
  isSaving,
  onClose,
  onMoved,
  setIsSaving,
  target,
}: {
  currency: PlanCurrency
  isSaving: boolean
  onClose: () => void
  onMoved: () => void
  setIsSaving: (saving: boolean) => void
  target: MoneyMoveTarget
}) {
  const { planId } = planRoute.useParams()
  const { month } = planRoute.useLoaderData()
  const { today } = planRoute.useLoaderDeps()
  const id = useId()
  const queryClient = useQueryClient()
  const moveMoneyFn = useServerFn(moveMoney)
  const options = useQuery({
    queryKey: ['money-move-options', planId, month, today],
    queryFn: () => getMoneyMoveOptions({ data: { planId, month, today } }),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const [sourceMonth, setSourceMonth] = useState(month)
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState(() =>
    formatMilliunitsForInput(
      target.available,
      currency.countryCode,
      currency.currencyCode,
    ),
  )
  const [error, setError] = useState<string | null>(null)
  const [amountInvalid, setAmountInvalid] = useState(false)
  const covering = target.available < 0
  const isReadyToAssign = target.categoryId === null
  const future = sourceMonth !== month
  const title = isReadyToAssign
    ? covering
      ? m.budget_fix_ready_to_assign()
      : m.budget_assign_money()
    : covering
      ? m.budget_cover_overspending()
      : m.budget_move_money()
  const action = covering
    ? isReadyToAssign
      ? m.budget_unassign()
      : m.budget_cover()
    : isReadyToAssign
      ? m.budget_assign()
      : m.budget_move()
  const format = (amount: number) =>
    formatCurrencyForCountry(
      amount / 1000,
      currency.countryCode,
      currency.currencyCode,
    )
  const { groups, futureMonths, amounts } = moneyMoveChoices({
    data: options.data,
    categoryId: target.categoryId,
    sourceMonth,
    future,
    covering,
    format,
  })
  const targetAvailable = isReadyToAssign
    ? (options.data?.readyToAssign ?? target.available)
    : (options.data?.categories.find(
        (category) => category.id === target.categoryId,
      )?.available ?? target.available)
  const coverage = Math.max(
    0,
    Math.min(-targetAvailable, amounts.get(selected) ?? 0),
  )

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (isSaving) return
    setError(null)
    const amount = evaluateCurrencyToMilliunits(
      draft,
      currency.countryCode,
      currency.currencyCode,
    )
    setAmountInvalid(!covering && amount === null)
    if (!covering && amount === null) return
    if (!selected) return
    const anchor = { categoryId: target.categoryId, month }
    const other = {
      categoryId: selected === readyToAssignValue ? null : selected,
      month: covering ? sourceMonth : month,
    }
    setIsSaving(true)
    try {
      await moveMoneyFn({
        data: {
          planId,
          today,
          source: covering ? other : anchor,
          destination: covering ? anchor : other,
          ...(covering ? { kind: 'cover' } : { kind: 'move', amount: amount! }),
        },
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : m.budget_move_failed())
      setIsSaving(false)
      return
    }
    // A successful write must never become a retryable form if refreshing fails.
    setIsSaving(false)
    onClose()
    void queryClient.invalidateQueries({
      queryKey: ['ready-to-assign', planId],
    })
    onMoved()
  }

  return (
    <>
      <PopoverHeader>
        <PopoverTitle>{title}</PopoverTitle>
        <PopoverDescription>
          {target.name} · {formatPlanMonth(month)}
        </PopoverDescription>
      </PopoverHeader>
      {options.isPending ? (
        <p
          role="status"
          className="flex items-center gap-2 text-muted-foreground"
        >
          <Spinner />
          {m.budget_loading_categories()}
        </p>
      ) : options.isError ? (
        <>
          <FieldError>{m.budget_categories_failed()}</FieldError>
          <Button onClick={() => void options.refetch()} variant="outline">
            {m.budget_try_again()}
          </Button>
        </>
      ) : (
        <form onSubmit={(event) => void save(event)}>
          <fieldset disabled={isSaving}>
            <FieldGroup className="gap-4">
              {covering ? (
                <p className="text-sm text-muted-foreground">
                  {m.budget_amount_to_cover({
                    amount: format(Math.max(0, -targetAvailable)),
                  })}
                </p>
              ) : (
                <Field data-invalid={amountInvalid}>
                  <FieldLabel htmlFor={`${id}-amount`}>
                    {m.budget_amount()}
                  </FieldLabel>
                  <Input
                    id={`${id}-amount`}
                    inputMode="decimal"
                    value={draft}
                    aria-invalid={amountInvalid}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      setAmountInvalid(false)
                    }}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  {amountInvalid && (
                    <FieldError>{m.budget_amount_invalid()}</FieldError>
                  )}
                </Field>
              )}
              {covering && !isReadyToAssign && futureMonths.length > 0 && (
                <Field>
                  <FieldLabel htmlFor={`${id}-month`}>
                    {m.budget_from_month()}
                  </FieldLabel>
                  <Select
                    value={sourceMonth}
                    onValueChange={(value) => {
                      setSourceMonth(value as PlanMonth)
                      setSelected('')
                    }}
                  >
                    <SelectTrigger id={`${id}-month`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {[month, ...futureMonths].map((value) => (
                          <SelectItem key={value} value={value}>
                            {formatPlanMonth(value)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor={`${id}-category`}>
                  {covering
                    ? isReadyToAssign
                      ? m.budget_unassign_from()
                      : m.budget_cover_from()
                    : m.budget_to()}
                </FieldLabel>
                <SearchableSelect
                  emptyMessage={
                    covering
                      ? m.budget_no_cover_categories()
                      : m.budget_no_matching_categories()
                  }
                  groups={groups}
                  id={`${id}-category`}
                  onChange={setSelected}
                  placeholder={m.budget_choose_category()}
                  value={selected}
                />
                <FieldDescription>
                  {future
                    ? m.budget_future_amounts_hint()
                    : m.budget_available_amounts_hint()}
                </FieldDescription>
              </Field>
              {covering && selected && (
                <p className="text-sm" aria-live="polite">
                  {isReadyToAssign
                    ? m.budget_will_be_unassigned({ amount: format(coverage) })
                    : m.budget_will_be_moved({ amount: format(coverage) })}
                  {coverage < -targetAvailable && (
                    <>
                      {' '}
                      {m.budget_will_remain({
                        amount: format(-targetAvailable - coverage),
                      })}
                    </>
                  )}
                </p>
              )}
              {error && <FieldError>{error}</FieldError>}
              <div className="flex justify-end gap-2">
                <Button onClick={onClose} type="button" variant="outline">
                  {m.common_cancel()}
                </Button>
                <Button disabled={!selected || isSaving} type="submit">
                  {isSaving && <Spinner data-icon="inline-start" />}
                  {action}
                </Button>
              </div>
            </FieldGroup>
          </fieldset>
        </form>
      )}
    </>
  )
}

// Picker eligibility differs from the write: explicit destinations need no
// surplus, while cover sources use current Available or future Assigned.
function moneyMoveChoices({
  data,
  categoryId,
  sourceMonth,
  future,
  covering,
  format,
}: {
  data: Awaited<ReturnType<typeof getMoneyMoveOptions>> | undefined
  categoryId: string | null
  sourceMonth: PlanMonth
  future: boolean
  covering: boolean
  format: (amount: number) => string
}) {
  const futureMonths = [
    ...new Set(
      data?.futureAssignments.map((assignment) => assignment.month) ?? [],
    ),
  ]
  const groups: Array<SearchableSelectGroup> = []
  const amounts = new Map<string, number>()
  const futureAssigned = new Map(
    data?.futureAssignments
      .filter((assignment) => assignment.month === sourceMonth)
      .map((assignment) => [assignment.categoryId, assignment.amount]),
  )
  if (
    categoryId !== null &&
    !future &&
    (!covering || (data?.readyToAssign ?? 0) > 0)
  ) {
    const amount = data?.readyToAssign ?? 0
    amounts.set(readyToAssignValue, amount)
    groups.push({
      id: 'inflow',
      items: [
        {
          value: readyToAssignValue,
          label: m.budget_ready_to_assign(),
          detail: format(amount),
        },
      ],
    })
  }
  for (const category of data?.categories ?? []) {
    const amount = future
      ? (futureAssigned.get(category.id) ?? 0)
      : category.available
    if ((!future && category.id === categoryId) || (covering && amount <= 0))
      continue
    amounts.set(category.id, amount)
    let group = groups.find((item) => item.id === category.groupId)
    if (!group) {
      group = { id: category.groupId, label: category.groupName, items: [] }
      groups.push(group)
    }
    group.items.push({
      value: category.id,
      label: category.name,
      detail: format(amount),
    })
  }
  return { groups, futureMonths, amounts }
}
