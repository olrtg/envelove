import { createFileRoute } from '@tanstack/react-router'

import { apiRoute, methodNotAllowed, readBody } from '#/features/api/api.server'
import { requirePlan, todayIn } from '#/features/api/lookups.server'
import {
  deleteTransaction,
  updateTransaction,
  updateTransactionBody,
} from '#/features/api/transactions.server'

export const Route = createFileRoute(
  '/api/v1/plans/$planId/transactions/$transactionId',
)({
  server: {
    handlers: {
      PATCH: apiRoute(async ({ user, params, request }) => {
        requirePlan(user.id, params.planId)
        const today = todayIn(request)
        return updateTransaction(
          user.id,
          params.planId,
          params.transactionId,
          today,
          await readBody(request, updateTransactionBody),
        )
      }),
      DELETE: apiRoute(({ user, params }) => {
        requirePlan(user.id, params.planId)
        return deleteTransaction(user.id, params.planId, params.transactionId)
      }),
      ANY: methodNotAllowed,
    },
  },
})
