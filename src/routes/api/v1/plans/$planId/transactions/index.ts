import { createFileRoute } from '@tanstack/react-router'

import {
  apiRoute,
  methodNotAllowed,
  readBody,
  readQuery,
} from '#/features/api/api.server'
import { requirePlan, todayIn } from '#/features/api/lookups.server'
import {
  createTransactions,
  createTransactionsBody,
  listTransactions,
  listTransactionsQuery,
} from '#/features/api/transactions.server'

export const Route = createFileRoute('/api/v1/plans/$planId/transactions/')({
  server: {
    handlers: {
      GET: apiRoute(({ user, params, request }) => {
        requirePlan(user.id, params.planId)
        return listTransactions(
          user.id,
          params.planId,
          readQuery(request, listTransactionsQuery),
        )
      }),
      POST: apiRoute(
        async ({ user, params, request }) => {
          requirePlan(user.id, params.planId)
          const today = todayIn(request)
          return createTransactions(
            user.id,
            params.planId,
            today,
            await readBody(request, createTransactionsBody),
          )
        },
        { status: 201 },
      ),
      ANY: methodNotAllowed,
    },
  },
})
