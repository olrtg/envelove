import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Check,
  ChevronsUpDown,
  ContactRound,
  Eye,
  EyeOff,
  FileInput,
  FolderOpen,
  Keyboard,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  MessageCircle,
  PlusCircle,
  ReceiptText,
  Settings,
  Users,
  WalletCards,
} from 'lucide-react'
import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useFormatForAria, useFormatForDisplay } from '@tanstack/react-hotkeys'

import { Button } from '#/components/ui/button'
import { Kbd } from '#/components/ui/kbd'
import { appHotkeys } from '#/features/shortcuts/app-hotkeys'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog'
import {
  exclusive,
  forgetPlanHistory,
  pendingRetry,
} from '#/features/history/history-state'
import type { StartPlanDialog } from '#/features/plans/start-plan-dialog'
import { Checkbox } from '#/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { PlanCurrencyFields } from '#/features/plans/plan-currency-fields'
import { SharePlanDialog } from '#/features/plans/share-plan-dialog'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '#/components/ui/sidebar'
import { Spinner } from '#/components/ui/spinner'
import { useAmountsHidden, setAmountsHidden } from '#/hooks/use-amount-privacy'
import { AccountsSidebar } from '#/features/accounts/accounts-sidebar'
import {
  createPlan,
  deletePlan,
  listPlans,
  updatePlanSettings,
} from '#/features/plans/plans.functions'
import { authClient } from '#/lib/auth-client'
import type { CountryCode, CurrencyCode } from '#/lib/country-profiles'
import { m } from '#/paraglide/messages'

const YnabDialog = lazy(() => import('#/features/importing/ynab-dialog'))

type Plan = {
  id: string
  name: string
  country: CountryCode
  currency: CurrencyCode
  defaultTransactionCleared: boolean
  hideAfterReconciliation: boolean
  isOwner: boolean
}

type AccountUser = {
  email: string
}

function sidebarPlan(
  plan: Awaited<ReturnType<typeof listPlans>>[number],
): Plan {
  return { ...plan, country: plan.countryCode, currency: plan.currencyCode }
}

type PlanDraft = Pick<Plan, 'name' | 'country'> & {
  currency: CurrencyCode | ''
}
type SettingsDraft = Omit<Plan, 'currency'> & PlanDraft

const INITIAL_PLAN_DRAFT: PlanDraft = {
  name: '',
  country: 'US',
  currency: 'USD',
}

export function AppSidebar({
  activeAccountId,
  activeAllAccounts = false,
  activePayees = false,
  activeReflect = false,
  activeChat = false,
  activePlanId,
  startDialog,
  onStartDialogChange,
  onShowShortcuts,
  user,
}: {
  activeAccountId?: string
  activeAllAccounts?: boolean
  activePayees?: boolean
  activeReflect?: boolean
  activeChat?: boolean
  activePlanId?: string
  startDialog: StartPlanDialog
  onStartDialogChange: (dialog: StartPlanDialog) => void
  onShowShortcuts: () => void
  user: AccountUser
}) {
  const navigate = useNavigate()
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const hidden = useAmountsHidden()
  const formatForDisplay = useFormatForDisplay()
  const formatForAria = useFormatForAria()
  useEffect(
    () =>
      router.subscribe('onResolved', ({ hrefChanged }) => {
        if (hrefChanged) setOpenMobile(false)
      }),
    [router, setOpenMobile],
  )
  const listPlansFn = useServerFn(listPlans)
  const createPlanFn = useServerFn(createPlan)
  const deletePlanFn = useServerFn(deletePlan)
  const updatePlanSettingsFn = useServerFn(updatePlanSettings)
  const [plans, setPlans] = useState<Array<Plan>>([])
  const [createPlanDraft, setCreatePlanDraft] =
    useState<PlanDraft>(INITIAL_PLAN_DRAFT)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isShareOpen, setIsShareOpen] = useState(false)
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft | null>(null)
  const [isLoadingPlans, setIsLoadingPlans] = useState(true)
  const [isCreatingPlan, setIsCreatingPlan] = useState(false)
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [createPlanError, setCreatePlanError] = useState<string | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)

  const path = useLocation({ select: (location) => location.pathname })
  const activePlan =
    plans.find((plan) => plan.id === activePlanId) ??
    (path === '/settings' ? plans[0] : null) ??
    null

  useEffect(() => {
    let ignore = false

    async function loadPlans() {
      setIsLoadingPlans(true)

      try {
        const persistedPlans = await listPlansFn()
        if (!ignore) {
          setPlans(persistedPlans.map(sidebarPlan))
        }
      } finally {
        if (!ignore) setIsLoadingPlans(false)
      }
    }

    void loadPlans()

    return () => {
      ignore = true
    }
  }, [listPlansFn])

  useEffect(() => {
    const firstPlan = plans.at(0)
    if (isLoadingPlans || path !== '/' || !firstPlan) return

    void navigate({
      to: '/plans/$planId',
      params: { planId: firstPlan.id },
      replace: true,
    })
  }, [path, isLoadingPlans, navigate, plans])

  function openSettings() {
    if (!activePlan) return
    setOpenMobile(false)
    setSettingsDraft(activePlan)
    setSettingsError(null)
    setIsSettingsOpen(true)
  }

  function closeCreatePlan() {
    setCreatePlanDraft(INITIAL_PLAN_DRAFT)
    setCreatePlanError(null)
    onStartDialogChange(null)
  }

  async function addPlan() {
    const name = createPlanDraft.name.trim()
    if (!name || !createPlanDraft.currency) return

    setIsCreatingPlan(true)
    setCreatePlanError(null)

    try {
      const savedPlan = await createPlanFn({
        data: {
          name,
          countryCode: createPlanDraft.country,
          currencyCode: createPlanDraft.currency,
        },
      })
      const newPlan = {
        id: savedPlan.id,
        name: savedPlan.name,
        country: savedPlan.countryCode,
        currency: savedPlan.currencyCode,
        defaultTransactionCleared: savedPlan.defaultTransactionCleared,
        hideAfterReconciliation: savedPlan.hideAfterReconciliation,
        isOwner: true,
      }
      setPlans((currentPlans) => [...currentPlans, newPlan])
      closeCreatePlan()
      await navigate({
        to: '/plans/$planId',
        params: { planId: newPlan.id },
      })
    } catch {
      setCreatePlanError(m.plans_create_failed())
    } finally {
      setIsCreatingPlan(false)
    }
  }

  async function saveSettings() {
    if (!settingsDraft) return

    const name = settingsDraft.name.trim()
    if (!name || !settingsDraft.currency) return
    const currencyChanged =
      settingsDraft.country !== activePlan?.country ||
      settingsDraft.currency !== activePlan.currency

    setIsSavingSettings(true)
    setSettingsError(null)

    try {
      const savedPlan = await updatePlanSettingsFn({
        data: {
          id: settingsDraft.id,
          name,
          ...(currencyChanged && {
            countryCode: settingsDraft.country,
            currencyCode: settingsDraft.currency,
          }),
          defaultTransactionCleared: settingsDraft.defaultTransactionCleared,
          hideAfterReconciliation: settingsDraft.hideAfterReconciliation,
        },
      })
      setPlans((currentPlans) =>
        currentPlans.map((plan) =>
          plan.id === savedPlan.id
            ? {
                ...plan,
                id: savedPlan.id,
                name: savedPlan.name,
                country: savedPlan.countryCode,
                currency: savedPlan.currencyCode,
                defaultTransactionCleared: savedPlan.defaultTransactionCleared,
                hideAfterReconciliation: savedPlan.hideAfterReconciliation,
              }
            : plan,
        ),
      )
      await router.invalidate({ sync: true })
      setSettingsDraft(null)
      setIsSettingsOpen(false)
    } catch {
      setSettingsError(m.plans_settings_save_failed())
    } finally {
      setIsSavingSettings(false)
    }
  }

  async function removePlan(id: string) {
    if (pendingRetry()) throw new Error(m.plans_delete_retry_first())
    await exclusive(async () => {
      const remaining = await deletePlanFn({ data: { id } })
      forgetPlanHistory(id)
      setPlans(remaining.map(sidebarPlan))
      setIsSettingsOpen(false)
      setSettingsDraft(null)
      const next = remaining.at(0)
      if (next)
        await navigate({
          to: '/plans/$planId',
          params: { planId: next.id },
          replace: true,
        })
      else await navigate({ to: '/', replace: true })
      router.clearCache({
        filter: (match) =>
          'planId' in match.params && match.params.planId === id,
      })
    })
  }

  return (
    <>
      <Sidebar>
        <SidebarHeader className="border-b p-3">
          <PlanSwitcher
            activePlan={activePlan}
            isLoading={isLoadingPlans}
            plans={plans}
            user={user}
            onCreatePlan={() => {
              setOpenMobile(false)
              onStartDialogChange('new')
            }}
            onImport={() => {
              setOpenMobile(false)
              onStartDialogChange('import')
            }}
            onOpenSettings={openSettings}
            onShare={() => {
              setOpenMobile(false)
              setIsShareOpen(true)
            }}
            onSelectPlan={(planId) => {
              void navigate({
                to: '/plans/$planId',
                params: { planId },
              })
            }}
          />
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup className="pb-0">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild={Boolean(activePlan)}
                    disabled={!activePlan}
                    isActive={
                      Boolean(activePlanId) &&
                      !activeAccountId &&
                      !activeAllAccounts &&
                      !activeReflect &&
                      !activeChat &&
                      !activePayees
                    }
                  >
                    {activePlan ? (
                      <Link
                        params={{ planId: activePlan.id }}
                        to="/plans/$planId"
                      >
                        <LayoutDashboard />
                        <span>{m.shell_nav_plan()}</span>
                      </Link>
                    ) : (
                      <>
                        <LayoutDashboard />
                        <span>{m.shell_nav_plan()}</span>
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild={Boolean(activePlan)}
                    disabled={!activePlan}
                    isActive={activeReflect}
                  >
                    {activePlan ? (
                      <Link
                        params={{ planId: activePlan.id }}
                        to="/plans/$planId/reflect"
                      >
                        <ReceiptText />
                        <span>{m.shell_nav_reflect()}</span>
                      </Link>
                    ) : (
                      <>
                        <ReceiptText />
                        <span>{m.shell_nav_reflect()}</span>
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild={Boolean(activePlan)}
                    disabled={!activePlan}
                    isActive={activeChat}
                  >
                    {activePlan ? (
                      <Link
                        params={{ planId: activePlan.id }}
                        to="/plans/$planId/chat"
                        search={{ connection: undefined }}
                      >
                        <MessageCircle />
                        <span>{m.shell_nav_budget_chat()}</span>
                      </Link>
                    ) : (
                      <>
                        <MessageCircle />
                        <span>{m.shell_nav_budget_chat()}</span>
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild={Boolean(activePlan)}
                    disabled={!activePlan}
                    isActive={Boolean(activePlan) && activeAllAccounts}
                  >
                    {activePlan ? (
                      <Link
                        params={{ planId: activePlan.id }}
                        to="/plans/$planId/accounts"
                      >
                        <WalletCards />
                        <span>{m.shell_nav_all_accounts()}</span>
                      </Link>
                    ) : (
                      <>
                        <WalletCards />
                        <span>{m.shell_nav_all_accounts()}</span>
                      </>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {activePlan && (
            <AccountsSidebar
              activeAccountId={activeAccountId}
              countryCode={activePlan.country}
              currencyCode={activePlan.currency}
              planId={activePlan.id}
            />
          )}
        </SidebarContent>
        <SidebarFooter className="border-t">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => setAmountsHidden(!hidden)}>
                {hidden ? <Eye /> : <EyeOff />}
                {hidden ? m.shell_show_amounts() : m.shell_hide_amounts()}
              </SidebarMenuButton>
            </SidebarMenuItem>
            {/* Phones and tablets without a keyboard have no use for it. */}
            <SidebarMenuItem className="max-md:hidden">
              <SidebarMenuButton
                aria-keyshortcuts={formatForAria(
                  appHotkeys['shortcuts.open'].hotkey,
                )}
                onClick={onShowShortcuts}
              >
                <Keyboard />
                {m.shortcuts_title()}
                {appHotkeys['shortcuts.open'].hotkey && (
                  <Kbd className="ml-auto">
                    {formatForDisplay(appHotkeys['shortcuts.open'].hotkey)}
                  </Kbd>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      {startDialog === 'import' && (
        <Suspense>
          <YnabDialog onClose={() => onStartDialogChange(null)} />
        </Suspense>
      )}
      <CreatePlanDialog
        draft={createPlanDraft}
        error={createPlanError}
        isCreating={isCreatingPlan}
        open={startDialog === 'new'}
        onCreate={addPlan}
        onDraftChange={setCreatePlanDraft}
        onOpenChange={closeCreatePlan}
      />

      {settingsDraft && activePlan?.id === settingsDraft.id && (
        <PlanSettingsDialog
          planName={activePlan.name}
          onDelete={
            activePlan.isOwner ? () => removePlan(settingsDraft.id) : undefined
          }
          draft={settingsDraft}
          error={settingsError}
          isSaving={isSavingSettings}
          open={isSettingsOpen}
          onDraftChange={setSettingsDraft}
          onOpenChange={setIsSettingsOpen}
          onSave={saveSettings}
        />
      )}

      {activePlan?.isOwner && (
        <SharePlanDialog
          open={isShareOpen}
          ownerEmail={user.email}
          plan={activePlan}
          onOpenChange={setIsShareOpen}
        />
      )}
    </>
  )
}

function PlanSwitcher({
  activePlan,
  isLoading,
  plans,
  user,
  onCreatePlan,
  onImport,
  onSelectPlan,
  onOpenSettings,
  onShare,
}: {
  activePlan: Plan | null
  isLoading: boolean
  plans: Array<Plan>
  user: AccountUser
  onCreatePlan: () => void
  onImport: () => void
  onSelectPlan: (planId: string) => void
  onOpenSettings: () => void
  onShare: () => void
}) {
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function signOut() {
    setIsSigningOut(true)

    try {
      const result = await authClient.signOut()
      if (result.error) return
      await navigate({ to: '/login' })
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              className="h-12 data-[state=open]:bg-sidebar-accent"
              size="lg"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <WalletCards className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">
                  {isLoading
                    ? m.shell_loading_plans()
                    : (activePlan?.name ?? m.shell_no_plans())}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="start"
            className="min-w-56"
            side="bottom"
            sideOffset={8}
          >
            <DropdownMenuGroup>
              <DropdownMenuItem className="gap-2 py-2" onSelect={onCreatePlan}>
                <PlusCircle className="text-muted-foreground" />
                {m.shell_new_plan()}
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2 py-2" onSelect={onImport}>
                <FileInput />
                {m.shell_import_from_ynab()}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  className="gap-2 py-2"
                  disabled={plans.length === 0}
                >
                  <FolderOpen className="text-muted-foreground" />
                  {m.shell_switch_plan()}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-52">
                  {(plans.every((plan) => plan.isOwner)
                    ? [{ label: null, items: plans }]
                    : [
                        {
                          label: m.shell_your_plans(),
                          items: plans.filter((plan) => plan.isOwner),
                        },
                        {
                          label: m.shell_shared_plans(),
                          items: plans.filter((plan) => !plan.isOwner),
                        },
                      ]
                  )
                    .filter((group) => group.items.length > 0)
                    .map((group, index) => (
                      <DropdownMenuGroup key={group.label ?? 'plans'}>
                        {index > 0 && <DropdownMenuSeparator />}
                        {group.label && (
                          <DropdownMenuLabel className="text-xs text-muted-foreground">
                            {group.label}
                          </DropdownMenuLabel>
                        )}
                        {group.items.map((plan) => (
                          <DropdownMenuItem
                            className="gap-2 py-2"
                            key={plan.id}
                            onSelect={() => onSelectPlan(plan.id)}
                          >
                            <span className="truncate">{plan.name}</span>
                            {plan.id === activePlan?.id && (
                              <Check className="ml-auto" />
                            )}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {activePlan ? (
                <DropdownMenuItem asChild className="gap-2 py-2">
                  <Link
                    params={{ planId: activePlan.id }}
                    to="/plans/$planId/payees"
                  >
                    <ContactRound />
                    {m.shell_manage_payees()}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem className="gap-2 py-2" disabled>
                  <ContactRound />
                  {m.shell_manage_payees()}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="gap-2 py-2"
                disabled={!activePlan}
                onSelect={onOpenSettings}
              >
                <Settings />
                {m.plans_settings_title()}
              </DropdownMenuItem>
              {activePlan?.isOwner && (
                <DropdownMenuItem className="gap-2 py-2" onSelect={onShare}>
                  <Users />
                  {m.plans_share_menu()}
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild className="gap-2 py-2">
                <Link to="/settings">
                  <Settings />
                  {m.shell_account_settings()}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={isSigningOut}
                onSelect={() => {
                  void signOut()
                }}
                variant="destructive"
              >
                {isSigningOut ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <LogOut />
                )}
                {m.auth_sign_out()}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function CreatePlanDialog({
  draft,
  error,
  isCreating,
  open,
  onCreate,
  onDraftChange,
  onOpenChange,
}: {
  draft: PlanDraft
  error: string | null
  isCreating: boolean
  open: boolean
  onCreate: () => void
  onDraftChange: (draft: PlanDraft) => void
  onOpenChange: (open: boolean) => void
}) {
  function updateDraft<TKey extends keyof PlanDraft>(
    key: TKey,
    value: PlanDraft[TKey],
  ) {
    onDraftChange({ ...draft, [key]: value })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void onCreate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{m.plans_create_title()}</DialogTitle>
            <DialogDescription>
              {m.plans_create_description()}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="py-2">
            <Field>
              <FieldLabel htmlFor="new-plan-name">
                {m.plans_name_label()}
              </FieldLabel>
              <Input
                autoFocus
                id="new-plan-name"
                onChange={(event) => updateDraft('name', event.target.value)}
                placeholder={m.plans_name_placeholder()}
                value={draft.name}
              />
            </Field>

            <PlanCurrencyFields
              country={draft.country}
              currency={draft.currency}
              onChange={(selection) =>
                onDraftChange({ ...draft, ...selection })
              }
            />

            {error && <FieldError>{error}</FieldError>}
          </FieldGroup>

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {m.common_cancel()}
            </Button>
            <Button
              disabled={!draft.name.trim() || !draft.currency || isCreating}
              type="submit"
            >
              {isCreating && <Spinner data-icon="inline-start" />}
              {isCreating ? m.plans_creating() : m.plans_create()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PlanSettingsDialog({
  planName,
  onDelete,
  draft,
  error,
  isSaving,
  open,
  onDraftChange,
  onOpenChange,
  onSave,
}: {
  planName: string
  // Only the owner can delete a Plan.
  onDelete?: () => Promise<void>
  draft: SettingsDraft
  error: string | null
  isSaving: boolean
  open: boolean
  onDraftChange: (draft: SettingsDraft) => void
  onOpenChange: (open: boolean) => void
  onSave: () => void
}) {
  function updateDraft<TKey extends keyof SettingsDraft>(
    key: TKey,
    value: SettingsDraft[TKey],
  ) {
    onDraftChange({ ...draft, [key]: value })
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{m.plans_settings_title()}</DialogTitle>
          <DialogDescription>
            {m.plans_settings_description()}
          </DialogDescription>
        </DialogHeader>

        <FieldGroup className="py-2">
          <Field>
            <FieldLabel htmlFor="plan-name">{m.plans_name_label()}</FieldLabel>
            <Input
              id="plan-name"
              onChange={(event) => updateDraft('name', event.target.value)}
              value={draft.name}
            />
          </Field>

          <PlanCurrencyFields
            country={draft.country}
            currency={draft.currency}
            onChange={(selection) => onDraftChange({ ...draft, ...selection })}
          />

          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">{m.plans_advanced()}</p>
            <Field className="items-start" orientation="horizontal">
              <Checkbox
                aria-describedby="default-transaction-cleared-description"
                checked={draft.defaultTransactionCleared}
                id="default-transaction-cleared"
                onCheckedChange={(checked) =>
                  updateDraft('defaultTransactionCleared', checked === true)
                }
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="default-transaction-cleared">
                  {m.plans_default_cleared_label()}
                </FieldLabel>
                <FieldDescription id="default-transaction-cleared-description">
                  {m.plans_default_cleared_description()}
                </FieldDescription>
              </div>
            </Field>
            <Field className="items-start" orientation="horizontal">
              <Checkbox
                id="show-after-reconciliation"
                aria-describedby="show-after-reconciliation-description"
                checked={!draft.hideAfterReconciliation}
                onCheckedChange={(checked) =>
                  updateDraft('hideAfterReconciliation', checked !== true)
                }
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="show-after-reconciliation">
                  {m.plans_show_reconciled_label()}
                </FieldLabel>
                <FieldDescription id="show-after-reconciliation-description">
                  {m.plans_show_reconciled_description()}
                </FieldDescription>
              </div>
            </Field>
          </div>

          {error && <FieldError>{error}</FieldError>}
        </FieldGroup>

        <DialogFooter>
          {onDelete && (
            <DeletePlanConfirmation
              planName={planName}
              disabled={isSaving}
              onDelete={onDelete}
            />
          )}
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {m.common_cancel()}
          </Button>
          <Button
            disabled={!draft.name.trim() || !draft.currency || isSaving}
            onClick={() => void onSave()}
          >
            {isSaving && <Spinner data-icon="inline-start" />}
            {isSaving ? m.common_saving() : m.plans_save_changes()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeletePlanConfirmation({
  planName,
  disabled,
  onDelete,
}: {
  planName: string
  disabled: boolean
  onDelete: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : m.plans_delete_failed())
      setBusy(false)
    }
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setError('')
          setOpen(next)
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          className="sm:mr-auto"
          variant="destructive"
          disabled={disabled}
        >
          {m.plans_delete_trigger()}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-all">
            {m.plans_delete_title({ name: planName })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {m.plans_delete_description()}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {m.common_cancel()}
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? m.plans_deleting() : m.plans_delete()}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
