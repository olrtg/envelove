import { createFileRoute, redirect } from '@tanstack/react-router'
import { useContext } from 'react'
import { FolderOpen } from 'lucide-react'

import { OpenStartPlanDialog } from '#/features/plans/start-plan-dialog'
import { listPlans } from '#/features/plans/plans.functions'
import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { m } from '#/paraglide/messages'

export const Route = createFileRoute('/_authenticated/')({
  // Redirect before rendering, so people with a Plan never see the empty state.
  beforeLoad: async () => {
    const firstPlan = (await listPlans()).at(0)
    if (firstPlan) {
      throw redirect({
        to: '/plans/$planId',
        params: { planId: firstPlan.id },
        replace: true,
      })
    }
  },
  component: Home,
})

function Home() {
  const openDialog = useContext(OpenStartPlanDialog)
  return (
    <main className="flex min-h-full flex-1 items-center justify-center p-6">
      <Empty className="max-w-lg border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen />
          </EmptyMedia>
          <EmptyTitle>{m.shell_home_title()}</EmptyTitle>
          <EmptyDescription>{m.shell_home_description()}</EmptyDescription>
        </EmptyHeader>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => openDialog('new')}>
            {m.shell_new_plan()}
          </Button>
          <Button variant="outline" onClick={() => openDialog('import')}>
            {m.shell_import_from_ynab()}
          </Button>
        </div>
      </Empty>
    </main>
  )
}
