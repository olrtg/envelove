import { useEffect } from 'react'
import {
  Outlet,
  ScriptOnce,
  createFileRoute,
  redirect,
  useMatches,
} from '@tanstack/react-router'

import { AppShell } from '#/components/app-shell'
import { WhatsNewDialog } from '#/components/whats-new-dialog'
import { getAuthSession } from '#/lib/auth.functions'
import { appVersion } from '#/lib/release'
import { getWhatsNew } from '#/lib/release.functions'
import { setTheme, syncThemeScript, userTheme } from '#/lib/theme'

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async () => {
    const session = await getAuthSession()

    if (!session?.user) {
      if (import.meta.env.DEV) {
        throw redirect({ href: '/api/dev/sign-in', reloadDocument: true })
      }

      throw redirect({ to: '/login' })
    }

    const whatsNew =
      session.user.lastSeenVersion === appVersion ? [] : await getWhatsNew()

    return { user: session.user, whatsNew }
  },
  component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
  const { user, whatsNew } = Route.useRouteContext()
  const theme = userTheme(user.theme)
  // The script covers server-rendered loads; the effect covers client
  // navigations such as signing in.
  useEffect(() => setTheme(theme), [theme])
  const matches = useMatches()
  const planMatch = matches.find(
    (match) => match.routeId === '/_authenticated/plans/$planId',
  )
  const accountMatch = matches.find(
    (match) =>
      match.routeId === '/_authenticated/plans/$planId/accounts/$accountId',
  )

  return (
    <>
      <ScriptOnce>{syncThemeScript(theme)}</ScriptOnce>
      {whatsNew.length > 0 && <WhatsNewDialog notes={whatsNew} />}
      <AppShell
        activeAccountId={
          accountMatch ? accountMatch.params.accountId : undefined
        }
        activeAllAccounts={matches.some(
          (match) =>
            match.routeId === '/_authenticated/plans/$planId/accounts/',
        )}
        activePayees={matches.some(
          (match) => match.routeId === '/_authenticated/plans/$planId/payees',
        )}
        activeReflect={matches.some(
          (match) => match.routeId === '/_authenticated/plans/$planId/reflect',
        )}
        activeChat={matches.some(
          (match) => match.routeId === '/_authenticated/plans/$planId/chat',
        )}
        activePlanId={planMatch ? planMatch.params.planId : undefined}
        user={user}
      >
        <Outlet />
      </AppShell>
    </>
  )
}
