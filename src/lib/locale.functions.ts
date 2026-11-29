import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '#/db'
import { user } from '#/db/schema'
import { requireUser } from '#/lib/auth-session.server'
import { locales } from '#/paraglide/runtime'

export const saveAccountLocale = createServerFn({ method: 'POST' })
  .validator(z.object({ locale: z.enum(locales) }))
  .handler(async ({ data }) => {
    const { id } = await requireUser()
    db.update(user).set({ locale: data.locale }).where(eq(user.id, id)).run()
  })
