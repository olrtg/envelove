import { historyInput } from '#/features/history/history.schemas'
import { captureAction } from '#/features/history/history.server'
import { savedAction } from '#/features/history/history-state'
import { createServerFn } from '@tanstack/react-start'
import {
  setResponseHeader,
  setResponseStatus,
} from '@tanstack/react-start/server'

import { requireUser } from '#/lib/auth-session.server'
import { m } from '#/paraglide/messages'

import {
  createPlanSchema,
  planIdSchema,
  sharePlanSchema,
  unsharePlanSchema,
  updatePlanSchema,
} from './plan.schemas'
import { findPlanSharing, sharePlan, unsharePlan } from './plan-sharing.server'
import {
  deleteOwnedPlan,
  findPlanByOwner,
  findPlansByOwner,
  insertPlan,
  updateOwnedPlan,
} from './plans.server'

export const listPlans = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await requireUser()
  setResponseHeader('Cache-Control', 'no-store')
  return findPlansByOwner(user.id)
})

export const getPlan = createServerFn({ method: 'GET' })
  .validator(planIdSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    const plan = await findPlanByOwner(data.id, user.id)

    if (!plan) {
      setResponseStatus(404)
      throw new Error(m.plans_not_found())
    }

    return plan
  })

export const createPlan = createServerFn({ method: 'POST' })
  .validator(createPlanSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    return insertPlan({ ownerId: user.id, ...data })
  })

const updatePlanSettingsRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(updatePlanSchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'updatePlanSettings', data, () => {
      const plan = updateOwnedPlan({ ownerId: user.id, ...data })

      if (!plan) {
        setResponseStatus(404)
        throw new Error(m.plans_not_found())
      }

      return plan
    })
  })

export const updatePlanSettings = savedAction(updatePlanSettingsRequest)

export const getPlanSharing = createServerFn({ method: 'GET' })
  .validator(planIdSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    const sharing = findPlanSharing(data.id, user.id)
    if (!sharing) {
      setResponseStatus(404)
      throw new Error(m.plans_not_found())
    }
    return sharing
  })

export const sharePlanWith = createServerFn({ method: 'POST' })
  .validator(sharePlanSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    const result = sharePlan(data.id, user.id, data.email)
    if (result === 'not_found') {
      setResponseStatus(404)
      throw new Error(m.plans_not_found())
    }
    if (result === 'not_allowed') {
      setResponseStatus(400)
      throw new Error(m.plans_share_not_allowed())
    }
  })

export const unsharePlanWith = createServerFn({ method: 'POST' })
  .validator(unsharePlanSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    if (!unsharePlan(data.id, user.id, data.userId)) {
      setResponseStatus(404)
      throw new Error(m.plans_not_found())
    }
  })

export const deletePlan = createServerFn({ method: 'POST' })
  .validator(planIdSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    if (!deleteOwnedPlan(data.id, user.id)) {
      setResponseStatus(404)
      throw new Error(m.plans_not_found())
    }
    return findPlansByOwner(user.id)
  })
