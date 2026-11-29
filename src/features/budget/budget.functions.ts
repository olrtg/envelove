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
  moneyMoveOptionsSchema,
  moveMoneySchema,
  setCategoryAssignedSchema,
} from './budget.schemas'
import {
  findOwnedMoneyMoveOptions,
  moveOwnedMoney,
  setOwnedCategoryAssigned,
} from './budget.server'

const setCategoryAssignedRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(setCategoryAssignedSchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'setCategoryAssigned', data, () => {
      const result = setOwnedCategoryAssigned({ ownerId: user.id, ...data })

      if (!result) {
        setResponseStatus(404)
        throw new Error(m.budget_category_not_found())
      }

      if (result.status === 'invalid_amount') {
        setResponseStatus(400)
        throw new Error(m.budget_amount_precision())
      }

      return result
    })
  })

export const getMoneyMoveOptions = createServerFn({ method: 'GET' })
  .validator(moneyMoveOptionsSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    const result = findOwnedMoneyMoveOptions({ ownerId: user.id, ...data })
    if (!result) {
      setResponseStatus(404)
      throw new Error(m.budget_plan_not_found())
    }
    return result
  })

const moveMoneyRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(moveMoneySchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'moveMoney', data, () => {
      const result = moveOwnedMoney({ ownerId: user.id, ...data })
      if (result.status === 'ok') return result

      const errors = {
        not_found: m.budget_plan_not_found,
        invalid_endpoint: m.budget_invalid_endpoint,
        invalid_amount: m.budget_invalid_move_amount,
        nothing_to_cover: m.budget_nothing_to_cover,
        source_empty: m.budget_source_empty,
      }
      setResponseStatus(result.status === 'not_found' ? 404 : 400)
      throw new Error(errors[result.status]())
    })
  })

export const setCategoryAssigned = savedAction(setCategoryAssignedRequest)

export const moveMoney = savedAction(moveMoneyRequest)
