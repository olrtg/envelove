import { and, asc, eq } from 'drizzle-orm'

import { db } from '#/db'
import { categories, categoryGroups, plans } from '#/db/schema'
import { findAccountsByPlanOwner } from '#/features/accounts/accounts.server'
import { findPayeesByPlanOwner } from '#/features/payees/payees.server'
import { findPlansByOwner } from '#/features/plans/plans.server'
import { canAccessPlan } from '#/features/plans/plan-access.server'
import { currentDayInZone } from '#/features/transactions/transaction-money'

import { ApiError } from './api.server'

// These functions define the v1 response shapes: snake_case, amounts in
// milliunits, and only fields we promise to keep.

export function requirePlan(userId: string, planId: string) {
  const plan = db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, planId), canAccessPlan(userId)))
    .get()
  if (!plan) throw new ApiError(404, 'not_found', 'Plan not found.')
}

// Plans store no time zone, so balances are as of today in the zone the
// script names, or UTC.
export function todayIn(request: Request) {
  const timeZone =
    new URL(request.url).searchParams.get('time_zone') ?? undefined
  try {
    return currentDayInZone(timeZone ?? 'UTC')
  } catch {
    throw new ApiError(
      400,
      'invalid_time_zone',
      'time_zone must be an IANA time zone, such as America/New_York.',
    )
  }
}

export async function listPlans(userId: string) {
  const rows = await findPlansByOwner(userId)
  return {
    plans: rows.map((plan) => ({
      id: plan.id,
      name: plan.name,
      country_code: plan.countryCode,
      currency_code: plan.currencyCode,
      is_owner: plan.isOwner,
      created_at: plan.createdAt,
    })),
  }
}

export async function listAccounts(
  userId: string,
  planId: string,
  today: string,
) {
  requirePlan(userId, planId)
  const rows = await findAccountsByPlanOwner({
    planId,
    ownerId: userId,
    today,
  })
  return {
    accounts: rows.map((account) => ({
      id: account.id,
      name: account.name,
      type: account.type,
      closed: account.closed,
      balance: account.workingBalance,
      cleared_balance: account.clearedBalance,
      uncleared_balance: account.unclearedBalance,
    })),
  }
}

// Unlike the Plan screen, this includes Inflow: Ready to Assign and the credit
// payment Categories, since scripts need their IDs to record transactions.
export function listCategories(userId: string, planId: string) {
  requirePlan(userId, planId)
  const groups = db
    .select()
    .from(categoryGroups)
    .where(eq(categoryGroups.planId, planId))
    .orderBy(asc(categoryGroups.position), asc(categoryGroups.createdAt))
    .all()
  const rows = db
    .select({
      id: categories.id,
      groupId: categories.categoryGroupId,
      name: categories.name,
      kind: categories.kind,
      hidden: categories.hidden,
    })
    .from(categories)
    .innerJoin(
      categoryGroups,
      eq(categories.categoryGroupId, categoryGroups.id),
    )
    .where(eq(categoryGroups.planId, planId))
    .orderBy(asc(categories.position), asc(categories.createdAt))
    .all()
  return {
    category_groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      kind: group.kind,
      categories: rows
        .filter((category) => category.groupId === group.id)
        .map((category) => ({
          id: category.id,
          name: category.name,
          kind: category.kind,
          hidden: category.hidden,
        })),
    })),
  }
}

export async function listPayees(userId: string, planId: string) {
  requirePlan(userId, planId)
  const rows = (await findPayeesByPlanOwner(planId, userId)) ?? []
  return {
    payees: rows.map((payee) => ({ id: payee.id, name: payee.name })),
  }
}
