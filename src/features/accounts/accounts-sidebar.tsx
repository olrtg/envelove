import { useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  ListFilter,
  LoaderCircle,
  Plus,
  Settings,
  WalletCards,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'

import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#/components/ui/collapsible'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { refreshHistoryViews } from '#/features/history/history-state'
import {
  evaluateCurrencyToMilliunits,
  formatMilliunitsForInput,
  getLocalDate,
  parseBankBalance,
} from '#/features/transactions/transaction-money'
import { interestRateScale } from './loan-payoff'
import { useMoney, useAmountsHidden } from '#/hooks/use-amount-privacy'
import type { CountryCode, CurrencyCode } from '#/lib/country-profiles'
import { cn } from '#/lib/utils'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '#/components/ui/sidebar'

import { createAccount, updateAccount } from './accounts.functions'
import {
  planAccountsQueryKey,
  planAccountsQueryOptions,
} from './accounts.queries'
import {
  accountGroupLabel,
  accountGroups,
  accountTypeDetails,
  accountTypeLabel,
} from './account-types'
import { accountTypeSchema, accountTypes } from './account.schemas'
import {
  accountGroupings,
  accountSorts,
  isAssetAccount,
  setAccountListView,
  sortAccounts,
  useAccountListView,
} from './account-list-view'
import type { AccountGroup } from './account-types'
import type { AccountGrouping, AccountSort } from './account-list-view'
import type { AccountType } from './account.schemas'
import { m } from '#/paraglide/messages'

type Account = {
  id: string
  planId: string
  name: string
  type: AccountType
  closed: boolean
  interestRate: number | null
  minimumPayment: number | null
}

// Loans also take an interest rate and the lender's monthly payment.
type LoanDraft = { rate: string; payment: string }
type SettingsDraft = Account & LoanDraft

type AccountWithBalance = Account & {
  workingBalance: number
}

type PlanCurrency = {
  countryCode: CountryCode
  currencyCode: CurrencyCode
}

type CreateAccountDraft = LoanDraft & {
  name: string
  type: AccountType
  balance: string
}

const INITIAL_ACCOUNT_DRAFT: CreateAccountDraft = {
  name: '',
  type: 'checking',
  balance: '',
  rate: '',
  payment: '',
}

const isLoan = (type: AccountType) => accountTypeDetails[type].group === 'loans'

// Blank fields clear the detail; null means a field is invalid.
function parseLoanDraft(draft: LoanDraft, currency: PlanCurrency) {
  const rateText = draft.rate.trim().replace(',', '.')
  const rate = rateText ? Number(rateText) : null
  const interestRate =
    rate === null
      ? null
      : Number.isFinite(rate) && rate >= 0 && rate <= 100
        ? Math.round(rate * interestRateScale)
        : undefined
  const minimumPayment = draft.payment.trim()
    ? (evaluateCurrencyToMilliunits(
        draft.payment,
        currency.countryCode,
        currency.currencyCode,
      ) ?? undefined)
    : null
  if (interestRate === undefined || minimumPayment === undefined) return null
  return { interestRate, minimumPayment }
}

function loanDraftOf(account: Account, currency: PlanCurrency): LoanDraft {
  return {
    rate:
      account.interestRate === null
        ? ''
        : String(account.interestRate / interestRateScale),
    payment:
      account.minimumPayment === null
        ? ''
        : formatMilliunitsForInput(
            account.minimumPayment,
            currency.countryCode,
            currency.currencyCode,
          ),
  }
}

function defaultsToDebt(type: AccountType) {
  const group = accountTypeDetails[type].group
  return group === 'credit' || group === 'loans' || type === 'liability'
}

export function AccountsSidebar({
  activeAccountId,
  countryCode,
  currencyCode,
  planId,
}: {
  activeAccountId?: string
  countryCode: CountryCode
  currencyCode: CurrencyCode
  planId: string
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const createAccountFn = useServerFn(createAccount)
  const updateAccountFn = useServerFn(updateAccount)
  const accountsQuery = useQuery(
    planAccountsQueryOptions(planId, getLocalDate()),
  )
  const accounts = accountsQuery.data ?? []
  const currency = { countryCode, currencyCode }
  const hidden = useAmountsHidden()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [createDraft, setCreateDraft] = useState(INITIAL_ACCOUNT_DRAFT)
  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState<string | null>(null)

  function openCreateAccount() {
    setCreateDraft(INITIAL_ACCOUNT_DRAFT)
    setCreateError(null)
    setIsCreateOpen(true)
  }

  function openAccountSettings(account: Account) {
    setSettingsDraft({ ...account, ...loanDraftOf(account, currency) })
    setSettingsError(null)
  }

  async function addAccount() {
    const name = createDraft.name.trim()
    if (!name) return
    const startingBalance = createDraft.balance.trim()
      ? parseBankBalance(
          createDraft.balance,
          countryCode,
          currencyCode,
          defaultsToDebt(createDraft.type),
        )
      : 0
    if (startingBalance === null) {
      setCreateError(m.accounts_invalid_balance({ currency: currencyCode }))
      return
    }
    const loan = isLoan(createDraft.type)
      ? parseLoanDraft(createDraft, currency)
      : {}
    if (!loan) {
      setCreateError(
        m.accounts_invalid_loan_details({ currency: currencyCode }),
      )
      return
    }

    setIsCreating(true)
    setCreateError(null)

    try {
      await createAccountFn({
        data: {
          planId,
          name,
          type: createDraft.type,
          startingBalance,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          ...loan,
        },
      })
      void queryClient.invalidateQueries({
        queryKey: ['ready-to-assign', planId],
      })
      await queryClient.invalidateQueries({
        queryKey: planAccountsQueryKey(planId),
      })
      router.clearCache()
      await router.invalidate()
      setIsCreateOpen(false)
      // The open plan and register keep local copies of their loader data.
      if (startingBalance !== 0) refreshHistoryViews()
    } catch {
      setCreateError(m.accounts_create_failed())
    } finally {
      setIsCreating(false)
    }
  }

  async function saveAccount() {
    if (!settingsDraft) return

    await persistAccount(settingsDraft)
  }

  async function changeAccountStatus(closed: boolean) {
    if (!settingsDraft) return

    await persistAccount({ ...settingsDraft, closed })
  }

  async function persistAccount(accountDraft: SettingsDraft) {
    const name = accountDraft.name.trim()
    if (!name) return
    // Hide amounts keeps the loan fields out of the dialog, so leave them.
    const loan =
      isLoan(accountDraft.type) && !hidden
        ? parseLoanDraft(accountDraft, currency)
        : {}
    if (!loan) {
      setSettingsError(
        m.accounts_invalid_loan_details({ currency: currencyCode }),
      )
      return
    }

    setIsSaving(true)
    setSettingsError(null)

    try {
      await updateAccountFn({
        data: {
          id: accountDraft.id,
          name,
          closed: accountDraft.closed,
          ...loan,
        },
      })
      await queryClient.invalidateQueries({
        queryKey: planAccountsQueryKey(planId),
      })
      void router.invalidate()
      setSettingsDraft(null)
    } catch {
      setSettingsError(m.accounts_save_failed())
    } finally {
      setIsSaving(false)
    }
  }

  const view = useAccountListView()
  const money = useMoney(currency)
  const sortedAccounts = sortAccounts(accounts, view.sort)
  const openAccounts = sortedAccounts.filter((account) => !account.closed)
  const closedAccounts = sortedAccounts.filter((account) => account.closed)
  const netWorth = openAccounts.reduce(
    (total, account) => total + account.workingBalance,
    0,
  )
  const groups =
    view.grouping === 'net-worth'
      ? [
          {
            key: 'assets',
            label: m.accounts_group_assets(),
            accounts: openAccounts.filter((a) => isAssetAccount(a.type)),
          },
          {
            key: 'debts',
            label: m.accounts_group_debts(),
            accounts: openAccounts.filter((a) => !isAssetAccount(a.type)),
          },
        ]
      : accountGroups.map((group) => ({
          key: group,
          label: accountGroupLabel(group),
          accounts: openAccounts.filter(
            (account) => accountTypeDetails[account.type].group === group,
          ),
        }))

  return (
    <>
      <SidebarGroup>
        <SidebarGroupLabel>{m.accounts_title()}</SidebarGroupLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarGroupAction
              aria-label={m.accounts_view_options()}
              className="right-10"
              title={m.accounts_view_options()}
            >
              <ListFilter />
            </SidebarGroupAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{m.accounts_group_by()}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={view.grouping}
                onValueChange={(grouping) =>
                  setAccountListView({
                    ...view,
                    grouping: grouping as AccountGrouping,
                  })
                }
              >
                {accountGroupings.map((grouping) => (
                  <DropdownMenuRadioItem key={grouping} value={grouping}>
                    {grouping === 'net-worth'
                      ? m.accounts_group_by_net_worth()
                      : m.accounts_group_by_type()}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{m.accounts_sort_by()}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={view.sort}
                onValueChange={(sort) =>
                  setAccountListView({ ...view, sort: sort as AccountSort })
                }
              >
                {accountSorts.map((sort) => (
                  <DropdownMenuRadioItem key={sort} value={sort}>
                    {sort === 'name'
                      ? m.accounts_sort_name()
                      : sort === 'created'
                        ? m.accounts_sort_created()
                        : m.accounts_sort_balance()}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <SidebarGroupAction
          aria-label={m.accounts_add()}
          disabled={hidden}
          onClick={openCreateAccount}
          title={m.accounts_add()}
        >
          <Plus />
        </SidebarGroupAction>
        <SidebarGroupContent className="grid gap-2">
          {accountsQuery.isPending && (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              {m.accounts_loading()}
            </p>
          )}

          {accountsQuery.isError && (
            <p className="px-2 py-1 text-xs text-destructive" role="alert">
              {m.accounts_load_failed()}
            </p>
          )}

          {accountsQuery.isSuccess && accounts.length === 0 && (
            <Empty className="border py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <WalletCards />
                </EmptyMedia>
                <EmptyTitle>{m.accounts_empty_title()}</EmptyTitle>
                <EmptyDescription>
                  {m.accounts_empty_description()}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  disabled={hidden}
                  onClick={openCreateAccount}
                  size="sm"
                  type="button"
                >
                  <Plus data-icon="inline-start" />
                  {m.accounts_add()}
                </Button>
              </EmptyContent>
            </Empty>
          )}

          {openAccounts.length > 0 && (
            <div className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {m.accounts_net_worth()}
              </span>
              <span
                className={cn(
                  'shrink-0 tabular-nums',
                  netWorth < 0 && 'text-destructive',
                )}
              >
                {money(netWorth)}
              </span>
            </div>
          )}

          {accounts.length > 0 && (
            <SidebarMenu>
              {groups.map((group) => (
                <AccountGroupList
                  accounts={group.accounts}
                  currency={currency}
                  key={group.key}
                  label={group.label}
                  showTotal
                  activeAccountId={activeAccountId}
                  onOpenSettings={openAccountSettings}
                  planId={planId}
                />
              ))}

              {closedAccounts.length > 0 && (
                <AccountGroupList
                  accounts={closedAccounts}
                  currency={currency}
                  defaultOpen={closedAccounts.some(
                    (account) => account.id === activeAccountId,
                  )}
                  label={m.accounts_closed()}
                  muted
                  activeAccountId={activeAccountId}
                  onOpenSettings={openAccountSettings}
                  planId={planId}
                />
              )}
            </SidebarMenu>
          )}
        </SidebarGroupContent>
      </SidebarGroup>

      <CreateAccountDialog
        draft={createDraft}
        currencyCode={currencyCode}
        error={createError}
        isCreating={isCreating}
        open={isCreateOpen && !hidden}
        onCreate={addAccount}
        onDraftChange={setCreateDraft}
        onOpenChange={setIsCreateOpen}
      />

      <AccountSettingsDialog
        currencyCode={currencyCode}
        draft={settingsDraft}
        error={settingsError}
        isSaving={isSaving}
        onDraftChange={setSettingsDraft}
        onOpenChange={(open) => {
          if (!open) setSettingsDraft(null)
        }}
        onChangeClosed={changeAccountStatus}
        onSave={saveAccount}
      />
    </>
  )
}

function AccountGroupList({
  accounts,
  activeAccountId,
  currency,
  defaultOpen = true,
  label,
  muted = false,
  onOpenSettings,
  planId,
  showTotal = false,
}: {
  accounts: Array<AccountWithBalance>
  activeAccountId?: string
  currency: PlanCurrency
  defaultOpen?: boolean
  label: string
  muted?: boolean
  onOpenSettings: (account: Account) => void
  planId: string
  showTotal?: boolean
}) {
  const money = useMoney(currency)
  if (accounts.length === 0) return null

  const groupBalance = accounts.reduce(
    (total, account) => total + account.workingBalance,
    0,
  )

  return (
    <Collapsible
      asChild
      className="group/collapsible"
      defaultOpen={defaultOpen}
    >
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton
            className="text-xs uppercase tracking-wider group-has-data-[sidebar=menu-action]/menu-item:pr-2"
            tooltip={label}
          >
            <ChevronRight className="transition-transform group-data-[state=open]/collapsible:rotate-90" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {showTotal && (
              <span
                className={cn(
                  'shrink-0 pr-2.25 tracking-normal normal-case tabular-nums',
                  groupBalance < 0 && 'text-destructive',
                )}
              >
                {money(groupBalance)}
              </span>
            )}
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <AccountList
            accounts={accounts}
            activeAccountId={activeAccountId}
            currency={currency}
            muted={muted}
            onOpenSettings={onOpenSettings}
            planId={planId}
          />
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

function AccountList({
  accounts,
  activeAccountId,
  currency,
  muted = false,
  onOpenSettings,
  planId,
}: {
  accounts: Array<AccountWithBalance>
  activeAccountId?: string
  currency: PlanCurrency
  muted?: boolean
  onOpenSettings: (account: Account) => void
  planId: string
}) {
  const money = useMoney(currency)
  return (
    <SidebarMenuSub className="mx-0 translate-x-0 border-l-0 px-0">
      {accounts.map((account) => (
        <SidebarMenuSubItem key={account.id}>
          <SidebarMenuSubButton
            asChild
            className={cn(
              'translate-x-0 pl-8 group-hover/menu-sub-item:bg-sidebar-accent group-hover/menu-sub-item:text-sidebar-accent-foreground',
              muted && 'text-muted-foreground',
            )}
            isActive={activeAccountId === account.id}
          >
            <Link
              params={{ accountId: account.id, planId }}
              to="/plans/$planId/accounts/$accountId"
            >
              <span className="min-w-0 flex-1 truncate">{account.name}</span>
              <Badge
                className={cn('tabular-nums', muted && 'text-muted-foreground')}
                variant={
                  !muted && account.workingBalance < 0
                    ? 'destructive'
                    : 'secondary'
                }
              >
                {money(account.workingBalance)}
              </Badge>
            </Link>
          </SidebarMenuSubButton>
          <SidebarMenuAction
            aria-label={m.accounts_edit({ name: account.name })}
            className="top-1 right-auto left-1.5 text-muted-foreground group-focus-within/menu-sub-item:opacity-100 group-hover/menu-sub-item:opacity-100 hover:bg-transparent hover:text-sidebar-accent-foreground md:opacity-0"
            onClick={() => onOpenSettings(account)}
            title={m.accounts_edit({ name: account.name })}
            type="button"
          >
            <Settings />
          </SidebarMenuAction>
        </SidebarMenuSubItem>
      ))}
    </SidebarMenuSub>
  )
}

function CreateAccountDialog({
  draft,
  currencyCode,
  error,
  isCreating,
  open,
  onCreate,
  onDraftChange,
  onOpenChange,
}: {
  draft: CreateAccountDraft
  currencyCode: CurrencyCode
  error: string | null
  isCreating: boolean
  open: boolean
  onCreate: () => void
  onDraftChange: (draft: CreateAccountDraft) => void
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-md:max-h-[calc(100dvh-2rem)] max-md:overflow-y-auto sm:max-w-lg">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onCreate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{m.accounts_add_title()}</DialogTitle>
            <DialogDescription>
              {m.accounts_add_description()}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 py-2">
            <div className="grid gap-2">
              <Label>{m.accounts_type_label()}</Label>
              <Select
                onValueChange={(value) =>
                  onDraftChange({
                    ...draft,
                    type: accountTypeSchema.parse(value),
                  })
                }
                value={draft.type}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accountGroups.map((group, groupIndex) => (
                    <AccountTypeSelectGroup
                      group={group}
                      key={group}
                      showSeparator={groupIndex > 0}
                    />
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="new-account-name">
                {m.accounts_name_label()}
              </Label>
              <Input
                autoFocus
                id="new-account-name"
                maxLength={80}
                onChange={(event) =>
                  onDraftChange({ ...draft, name: event.target.value })
                }
                placeholder={m.accounts_name_placeholder()}
                value={draft.name}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="new-account-balance">
                {m.accounts_starting_balance_label({ currency: currencyCode })}
              </Label>
              <Input
                id="new-account-balance"
                inputMode="decimal"
                placeholder="0"
                value={draft.balance}
                aria-describedby="new-account-balance-help"
                onChange={(event) =>
                  onDraftChange({ ...draft, balance: event.target.value })
                }
              />
              <p
                id="new-account-balance-help"
                className="text-xs text-muted-foreground"
              >
                {defaultsToDebt(draft.type)
                  ? m.accounts_balance_help_debt()
                  : m.accounts_balance_help()}
              </p>
            </div>

            {isLoan(draft.type) && (
              <LoanFields
                currencyCode={currencyCode}
                draft={draft}
                idPrefix="new-account"
                onChange={(loan) => onDraftChange({ ...draft, ...loan })}
              />
            )}

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {m.common_cancel()}
            </Button>
            <Button disabled={!draft.name.trim() || isCreating} type="submit">
              {isCreating ? m.accounts_adding() : m.accounts_add()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AccountTypeSelectGroup({
  group,
  showSeparator,
}: {
  group: AccountGroup
  showSeparator: boolean
}) {
  const types = accountTypes.filter(
    (type) => accountTypeDetails[type].group === group,
  )

  return (
    <>
      {showSeparator && <SelectSeparator />}
      <SelectGroup>
        <SelectLabel>{accountGroupLabel(group)}</SelectLabel>
        {types.map((type) => (
          <SelectItem key={type} value={type}>
            {accountTypeLabel(type)}
          </SelectItem>
        ))}
      </SelectGroup>
    </>
  )
}

function LoanFields({
  currencyCode,
  draft,
  idPrefix,
  onChange,
}: {
  currencyCode: CurrencyCode
  draft: LoanDraft
  idPrefix: string
  onChange: (draft: LoanDraft) => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
      <div className="grid content-start gap-2">
        <Label htmlFor={`${idPrefix}-rate`}>
          {m.accounts_interest_rate_label()}
        </Label>
        <Input
          id={`${idPrefix}-rate`}
          inputMode="decimal"
          placeholder="0"
          value={draft.rate}
          onChange={(event) => onChange({ ...draft, rate: event.target.value })}
        />
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={`${idPrefix}-payment`}>
          {m.accounts_minimum_payment_label({ currency: currencyCode })}
        </Label>
        <Input
          id={`${idPrefix}-payment`}
          inputMode="decimal"
          aria-describedby={`${idPrefix}-payment-help`}
          value={draft.payment}
          onChange={(event) =>
            onChange({ ...draft, payment: event.target.value })
          }
        />
        <p
          id={`${idPrefix}-payment-help`}
          className="text-xs text-muted-foreground"
        >
          {m.accounts_minimum_payment_help()}
        </p>
      </div>
    </div>
  )
}

function AccountSettingsDialog({
  currencyCode,
  draft,
  error,
  isSaving,
  onChangeClosed,
  onDraftChange,
  onOpenChange,
  onSave,
}: {
  currencyCode: CurrencyCode
  draft: SettingsDraft | null
  error: string | null
  isSaving: boolean
  onChangeClosed: (closed: boolean) => void
  onDraftChange: (draft: SettingsDraft | null) => void
  onOpenChange: (open: boolean) => void
  onSave: () => void
}) {
  const hidden = useAmountsHidden()
  return (
    <Dialog onOpenChange={onOpenChange} open={draft !== null}>
      <DialogContent className="max-md:max-h-[calc(100dvh-2rem)] max-md:overflow-y-auto sm:max-w-lg">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onSave()
          }}
        >
          <DialogHeader>
            <DialogTitle>{m.accounts_settings_title()}</DialogTitle>
            <DialogDescription>
              {m.accounts_settings_description()}
            </DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="grid gap-5 py-2">
              <div className="grid gap-2">
                <Label htmlFor="account-name">{m.accounts_name_label()}</Label>
                <Input
                  id="account-name"
                  maxLength={80}
                  onChange={(event) =>
                    onDraftChange({ ...draft, name: event.target.value })
                  }
                  value={draft.name}
                />
              </div>

              {isLoan(draft.type) && !hidden && (
                <LoanFields
                  currencyCode={currencyCode}
                  draft={draft}
                  idPrefix="account"
                  onChange={(loan) => onDraftChange({ ...draft, ...loan })}
                />
              )}

              <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                <div className="grid gap-1">
                  <p className="text-sm font-medium">
                    {draft.closed
                      ? m.accounts_reopen_title()
                      : m.accounts_close_title()}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {draft.closed
                      ? m.accounts_reopen_description()
                      : m.accounts_close_description()}
                  </p>
                </div>
                <Button
                  disabled={isSaving}
                  onClick={() => void onChangeClosed(!draft.closed)}
                  type="button"
                  variant={draft.closed ? 'outline' : 'destructive'}
                >
                  {isSaving ? (
                    <LoaderCircle className="animate-spin" />
                  ) : draft.closed ? (
                    <ArchiveRestore />
                  ) : (
                    <Archive />
                  )}
                  {draft.closed ? m.accounts_reopen() : m.accounts_close()}
                </Button>
              </div>

              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {m.common_cancel()}
            </Button>
            <Button disabled={!draft?.name.trim() || isSaving} type="submit">
              {isSaving ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  {m.common_saving()}
                </>
              ) : (
                m.accounts_save_changes()
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
