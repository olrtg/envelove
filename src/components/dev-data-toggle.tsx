import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'

import { listPlans } from '#/features/plans/plans.functions'

// Dev-only: flips between the Plans that `pnpm db:seed` and
// `src/db/seed-worst-case.ts` create. The Plan ID in the URL is the selection,
// so a reload keeps it.
const datasets = [
  { label: 'Demo data', match: (name: string) => name === 'Seed plan' },
  {
    label: 'Worst case',
    match: (name: string) => name.startsWith('Aleksandra'),
  },
  { label: 'Empty', match: (name: string) => name === 'Empty plan' },
]

export function DevDataToggle({ planId }: { planId?: string }) {
  const listPlansFn = useServerFn(listPlans)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [plans, setPlans] = useState<Array<{ id: string; name: string }>>([])

  useEffect(() => {
    void listPlansFn().then(setPlans)
  }, [listPlansFn])

  const options = datasets.flatMap((dataset) => {
    const plan = plans.find((candidate) => dataset.match(candidate.name))
    return plan ? [{ label: dataset.label, planId: plan.id }] : []
  })
  if (options.length < 2) return null

  return (
    <div
      role="radiogroup"
      aria-label="Dev data"
      style={{ fontFamily: 'system-ui, sans-serif' }}
      className="fixed bottom-3 left-1/2 z-[100] flex -translate-x-1/2 gap-0.5 rounded-full bg-neutral-200 p-0.5 text-xs text-neutral-700 shadow"
    >
      {options.map((option) => (
        <button
          key={option.planId}
          type="button"
          role="radio"
          aria-checked={option.planId === planId}
          className="whitespace-nowrap rounded-full px-3 py-1 aria-checked:bg-white aria-checked:text-neutral-950"
          onClick={() => {
            // Keep the current page (Reflect, Payees…) unless it belongs to
            // one Account, which the other Plan does not have.
            const rest = pathname
              .split('/')
              .slice(3)
              .join('/')
              .replace(/^accounts\/.+$/, 'accounts')
            void navigate({
              href: `/plans/${option.planId}${rest ? `/${rest}` : ''}`,
            })
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
