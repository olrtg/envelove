import { sql } from 'drizzle-orm'
import type { SQLWrapper } from 'drizzle-orm'

import { planMembers, plans } from '#/db/schema'

// The owner and every member can open and edit a Plan. Owner-only actions,
// such as deleting the Plan, compare plans.ownerId instead.
export function canAccessPlan(userId: string, planId: SQLWrapper = plans.id) {
  return sql`${planId} in (
    select ${plans.id} from ${plans} where ${plans.ownerId} = ${userId}
    union all
    select ${planMembers.planId} from ${planMembers} where ${planMembers.userId} = ${userId}
  )`
}
