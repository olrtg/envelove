import { createFileRoute } from '@tanstack/react-router'

import { apiRoute, methodNotAllowed } from '#/features/api/api.server'
import { listAccounts, todayIn } from '#/features/api/lookups.server'

export const Route = createFileRoute('/api/v1/plans/$planId/accounts')({
  server: {
    handlers: {
      GET: apiRoute(({ user, params, request }) =>
        listAccounts(user.id, params.planId, todayIn(request)),
      ),
      ANY: methodNotAllowed,
    },
  },
})
