import { and, asc, eq } from 'drizzle-orm'

import { db } from '#/db'
import { planMembers, plans, user } from '#/db/schema'
import { allowedEmails, emailAllowed } from '#/lib/auth-allowlist.server'
import { createId } from '#/lib/id'

function ownedPlan(planId: string, ownerId: string) {
  return db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.ownerId, ownerId)))
    .get()
}

// The owner sees who has access and which allowed emails could be added.
export function findPlanSharing(planId: string, ownerId: string) {
  if (!ownedPlan(planId, ownerId)) return null
  const members = db
    .select({ userId: user.id, email: user.email })
    .from(planMembers)
    .innerJoin(user, eq(user.id, planMembers.userId))
    .where(eq(planMembers.planId, planId))
    .orderBy(asc(planMembers.createdAt))
    .all()
  const owner = db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, ownerId))
    .get()
  const taken = new Set([owner?.email, ...members.map((m) => m.email)])
  return {
    members,
    candidates: allowedEmails().filter((email) => !taken.has(email)),
  }
}

// Sharing needs no invitation: anyone on the allowlist gets access at once.
// Someone who has never signed in gets their user row now, so their first
// sign-in opens the shared Plan instead of creating a blank one.
export function sharePlan(planId: string, ownerId: string, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase()
  if (!emailAllowed(email)) return 'not_allowed' as const
  return db.transaction(
    (tx) => {
      if (!ownedPlan(planId, ownerId)) return 'not_found' as const
      const existing = tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .get()
      if (existing?.id === ownerId) return 'not_allowed' as const
      const userId =
        existing?.id ??
        tx
          .insert(user)
          .values({
            id: createId(),
            name: email.split('@')[0],
            email,
            emailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: user.id })
          .get().id
      tx.insert(planMembers)
        .values({ planId, userId })
        .onConflictDoNothing()
        .run()
      return 'ok' as const
    },
    { behavior: 'immediate' },
  )
}

export function unsharePlan(planId: string, ownerId: string, userId: string) {
  if (!ownedPlan(planId, ownerId)) return false
  db.delete(planMembers)
    .where(and(eq(planMembers.planId, planId), eq(planMembers.userId, userId)))
    .run()
  return true
}
