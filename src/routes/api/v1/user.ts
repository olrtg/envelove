import { createFileRoute } from '@tanstack/react-router'

import { apiRoute, methodNotAllowed } from '#/features/api/api.server'

// Lets a script check that its key works and whose it is.
export const Route = createFileRoute('/api/v1/user')({
  server: {
    handlers: {
      GET: apiRoute(({ user }) => ({
        user: { id: user.id, email: user.email },
      })),
      ANY: methodNotAllowed,
    },
  },
})
