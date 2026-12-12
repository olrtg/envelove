import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeaders,
  setResponseHeader,
} from '@tanstack/react-start/server'
import { z } from 'zod'

import { auth } from '#/lib/auth'
import { requireUser } from '#/lib/auth-session.server'

// The plugin's own endpoints are blocked over HTTP, so Settings calls them here
// with the signed-in session; each one only sees the user's own keys.
export const listApiKeys = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    const { apiKeys } = await auth.api.listApiKeys({
      headers: getRequestHeaders(),
    })
    return apiKeys
      .map((key) => ({
        id: key.id,
        name: key.name ?? '',
        start: key.start,
        createdAt: key.createdAt,
        lastUsedAt: key.lastRequest,
      }))
      .sort((a, b) => b.createdAt.valueOf() - a.createdAt.valueOf())
  },
)

export const createApiKey = createServerFn({ method: 'POST' })
  .validator(z.object({ name: z.string().trim().min(1).max(32) }))
  .handler(async ({ data }) => {
    await requireUser()
    const created = await auth.api.createApiKey({
      body: { name: data.name },
      headers: getRequestHeaders(),
    })
    // The full key is only available now; the database keeps a hash.
    return { id: created.id, key: created.key }
  })

export const deleteApiKey = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1).max(256) }))
  .handler(async ({ data }) => {
    await requireUser()
    await auth.api.deleteApiKey({
      body: { keyId: data.id },
      headers: getRequestHeaders(),
    })
  })
