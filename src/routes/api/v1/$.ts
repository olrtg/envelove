import { createFileRoute } from '@tanstack/react-router'

import { notFound } from '#/features/api/api.server'

export const Route = createFileRoute('/api/v1/$')({
  server: { handlers: { ANY: notFound } },
})
