import { createFileRoute } from '@tanstack/react-router'

import { apiRoute, methodNotAllowed } from '#/features/api/api.server'
import { listPayees } from '#/features/api/lookups.server'

export const Route = createFileRoute('/api/v1/plans/$planId/payees')({
  server: {
    handlers: {
      GET: apiRoute(({ user, params }) => listPayees(user.id, params.planId)),
      ANY: methodNotAllowed,
    },
  },
})
