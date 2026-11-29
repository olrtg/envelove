import { m } from '#/paraglide/messages'

// Built-in groups and Ready to Assign keep their English names in the
// database, can't be renamed, and read in the app language instead.
export function builtInGroupName(group: { kind: string; name: string }) {
  if (group.kind === 'inflow') return m.categories_inflow_group()
  if (group.kind === 'credit_card_payments')
    return m.categories_credit_card_payments_group()
  return group.name
}

export function builtInCategoryName(category: { kind: string; name: string }) {
  return category.kind === 'ready_to_assign'
    ? m.categories_ready_to_assign()
    : category.name
}
