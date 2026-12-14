import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'

import { db } from '#/db'
import { user } from '#/db/schema'
import { requireUser } from '#/lib/auth-session.server'
import { appVersion } from '#/lib/release'
import { latestVersion, unseenReleaseNotes } from '#/lib/release.server'

export const getLatestVersion = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireUser()
    return latestVersion()
  },
)

// Release notes the user has not seen. Marks them seen right away when there
// is nothing to show, so the layout stops asking.
export const getWhatsNew = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { id, lastSeenVersion } = await requireUser()
    const notes = lastSeenVersion ? unseenReleaseNotes(lastSeenVersion) : []
    if (!notes.length) markSeen(id)
    return notes
  },
)

export const markWhatsNewSeen = createServerFn({ method: 'POST' }).handler(
  async () => markSeen((await requireUser()).id),
)

function markSeen(id: string) {
  db.update(user)
    .set({ lastSeenVersion: appVersion })
    .where(eq(user.id, id))
    .run()
}
