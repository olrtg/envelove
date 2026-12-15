import { Fragment, useState, useSyncExternalStore } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { HotkeysProvider, useHotkeys } from '@tanstack/react-hotkeys'
import {
  historySubscribe,
  historyViewSnapshot,
} from '#/features/history/history-state'
import { HistoryControls } from '#/features/history/history-controls'
import { AppSidebar } from '#/components/app-sidebar'
import { DevDataToggle } from '#/components/dev-data-toggle'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '#/components/ui/sidebar'
import { TooltipProvider } from '#/components/ui/tooltip'

import {
  appHotkeys,
  getPlatform,
  useSingleKeyShortcuts,
} from '#/features/shortcuts/app-hotkeys'
import { ShortcutsDialog } from '#/features/shortcuts/shortcuts-dialog'
import { OpenStartPlanDialog } from '#/features/plans/start-plan-dialog'
import type { StartPlanDialog } from '#/features/plans/start-plan-dialog'

export function AppShell({
  activeAccountId,
  activeAllAccounts,
  activePayees,
  activeReflect,
  activeChat,
  activePlanId,
  children,
  user,
}: {
  activeAccountId?: string
  activeAllAccounts?: boolean
  activePayees?: boolean
  activeReflect?: boolean
  activeChat?: boolean
  activePlanId?: string
  children: React.ReactNode
  user: { email: string }
}) {
  const [startDialog, setStartDialog] = useState<StartPlanDialog>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const singleKeyShortcuts = useSingleKeyShortcuts()
  const historyView = useSyncExternalStore(
    historySubscribe,
    historyViewSnapshot,
    () => 0,
  )
  return (
    <HotkeysProvider
      appHotkeys={appHotkeys}
      defaultOptions={{
        platform: getPlatform(),
        // Radix closes its menus and dialogs on keys it prevents first.
        hotkey: { ignoreDefaultPrevented: true },
      }}
      suspendCharacterKeys={!singleKeyShortcuts}
    >
      <GlobalShortcuts
        planId={activePlanId}
        onShowShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar
            key={historyView}
            startDialog={startDialog}
            onStartDialogChange={setStartDialog}
            onShowShortcuts={() => setShortcutsOpen(true)}
            activeAccountId={activeAccountId}
            activeAllAccounts={activeAllAccounts}
            activePayees={activePayees}
            activeReflect={activeReflect}
            activeChat={activeChat}
            activePlanId={activePlanId}
            user={user}
          />
          <SidebarInset className="relative min-w-0">
            <div className="flex items-center justify-between border-b px-3 py-2 md:contents">
              <SidebarTrigger className="max-md:size-10 md:absolute md:left-4 md:top-4" />
              <HistoryControls planId={activePlanId} />
            </div>
            <OpenStartPlanDialog value={setStartDialog}>
              <Fragment key={historyView}>{children}</Fragment>
            </OpenStartPlanDialog>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
      {import.meta.env.DEV && <DevDataToggle planId={activePlanId} />}
    </HotkeysProvider>
  )
}

function GlobalShortcuts({
  planId,
  onShowShortcuts,
}: {
  planId?: string
  onShowShortcuts: () => void
}) {
  const navigate = useNavigate()
  const enabled = Boolean(planId)
  const params = { planId: planId ?? '' }
  useHotkeys([
    { hotkey: appHotkeys['shortcuts.open'], callback: onShowShortcuts },
    {
      hotkey: appHotkeys['nav.plan'],
      callback: () => void navigate({ to: '/plans/$planId', params }),
      options: { enabled },
    },
    {
      hotkey: appHotkeys['nav.accounts'],
      callback: () => void navigate({ to: '/plans/$planId/accounts', params }),
      options: { enabled },
    },
    {
      hotkey: appHotkeys['nav.reflect'],
      callback: () => void navigate({ to: '/plans/$planId/reflect', params }),
      options: { enabled },
    },
    {
      hotkey: appHotkeys['nav.payees'],
      callback: () => void navigate({ to: '/plans/$planId/payees', params }),
      options: { enabled },
    },
    {
      hotkey: appHotkeys['nav.chat'],
      callback: () =>
        void navigate({
          to: '/plans/$planId/chat',
          params,
          search: { connection: undefined },
        }),
      options: { enabled },
    },
  ])
  return null
}
