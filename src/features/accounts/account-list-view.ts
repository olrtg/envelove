import { useSyncExternalStore } from 'react'
import { accountTypeDetails } from './account-types'
import type { AccountType } from './account.schemas'

export const accountGroupings = ['type', 'net-worth'] as const
export const accountSorts = ['name', 'balance', 'created'] as const
export type AccountGrouping = (typeof accountGroupings)[number]
export type AccountSort = (typeof accountSorts)[number]
export type AccountListView = { grouping: AccountGrouping; sort: AccountSort }

const defaultView: AccountListView = { grouping: 'type', sort: 'name' }

export function isAssetAccount(type: AccountType) {
  return accountTypeDetails[type].group === 'cash' || type === 'asset'
}

// Accounts arrive in creation order, which the stable sort keeps for ties.
export function sortAccounts<
  T extends { name: string; workingBalance: number },
>(accounts: Array<T>, sort: AccountSort) {
  const byName = (a: T, b: T) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  if (sort === 'name') return [...accounts].sort(byName)
  if (sort === 'balance')
    return [...accounts].sort(
      (a, b) =>
        Math.abs(b.workingBalance) - Math.abs(a.workingBalance) || byName(a, b),
    )
  return accounts
}

// A device preference, like hiding amounts.
const key = 'envelove.accountListView'
let sessionView: AccountListView | undefined
let cached: { raw: string | null; view: AccountListView } | undefined

function parse(raw: string | null): AccountListView {
  try {
    const value = raw ? JSON.parse(raw) : {}
    return {
      grouping: accountGroupings.includes(value.grouping)
        ? value.grouping
        : defaultView.grouping,
      sort: accountSorts.includes(value.sort) ? value.sort : defaultView.sort,
    }
  } catch {
    return defaultView
  }
}

function snapshot() {
  if (sessionView) return sessionView
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    // Storage blocked: fall back to the default.
  }
  // useSyncExternalStore needs the same object until the value changes.
  if (cached?.raw !== raw) cached = { raw, view: parse(raw) }
  return cached.view
}

export function setAccountListView(view: AccountListView) {
  try {
    localStorage.setItem(key, JSON.stringify(view))
    sessionView = undefined
  } catch {
    sessionView = view
  }
  window.dispatchEvent(new Event(key))
}

function subscribe(notify: () => void) {
  window.addEventListener(key, notify)
  window.addEventListener('storage', notify)
  return () => {
    window.removeEventListener(key, notify)
    window.removeEventListener('storage', notify)
  }
}

export const useAccountListView = () =>
  useSyncExternalStore(subscribe, snapshot, () => defaultView)
