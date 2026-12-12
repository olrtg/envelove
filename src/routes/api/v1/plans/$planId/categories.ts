import { createFileRoute } from '@tanstack/react-router'

import { apiRoute, methodNotAllowed } from '#/features/api/api.server'
import { listCategories } from '#/features/api/lookups.server'

export const Route = createFileRoute('/api/v1/plans/$planId/categories')({
  server: {
    handlers: {
      GET: apiRoute(({ user, params }) =>
        listCategories(user.id, params.planId),
      ),
      ANY: methodNotAllowed,
    },
  },
})
