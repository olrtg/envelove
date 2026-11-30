import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '#/db'
import { user } from '#/db/schema'
import { requireUser } from '#/lib/auth-session.server'
import { themes } from '#/lib/theme'

export const saveAccountTheme = createServerFn({ method: 'POST' })
  .validator(z.object({ theme: z.enum(themes) }))
  .handler(async ({ data }) => {
    const { id } = await requireUser()
    db.update(user).set({ theme: data.theme }).where(eq(user.id, id)).run()
  })
