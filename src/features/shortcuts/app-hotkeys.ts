import { useSyncExternalStore } from 'react'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { defineAppHotkeys, detectPlatform } from '@tanstack/react-hotkeys'
import { m } from '#/paraglide/messages'

// Every shortcut in Envelove, declared once so the cheat sheet lists them all,
// including those of pages that are not open. Components register them where
// their actions live. Each `group` is the part of the app where it works.
export const appHotkeys = defineAppHotkeys({
  'shortcuts.open': {
    hotkey: '?',
    meta: { group: 'general', label: () => m.shortcuts_open() },
  },
  'history.undo': {
    hotkey: 'Mod+Z',
    meta: { group: 'general', label: () => m.common_undo() },
    // Text fields keep their own undo.
    options: { ignoreInputs: true, requireReset: true },
  },
  'history.redo': {
    hotkey: 'Mod+Shift+Z',
    meta: { group: 'general', label: () => m.common_redo() },
    options: { ignoreInputs: true, requireReset: true },
  },
  'history.redo-alt': {
    hotkey: 'Control+Y',
    meta: { group: 'general', label: () => m.common_redo() },
    options: { ignoreInputs: true, requireReset: true },
  },
  'sidebar.toggle': {
    hotkey: 'Mod+B',
    meta: { group: 'general', label: () => m.shortcuts_toggle_sidebar() },
    options: { requireReset: true },
  },
  'nav.plan': {
    hotkey: ['G', 'P'],
    meta: { group: 'navigation', label: () => m.shortcuts_go_plan() },
  },
  'nav.accounts': {
    hotkey: ['G', 'A'],
    meta: { group: 'navigation', label: () => m.shortcuts_go_accounts() },
  },
  'nav.reflect': {
    hotkey: ['G', 'R'],
    meta: { group: 'navigation', label: () => m.shortcuts_go_reflect() },
  },
  'nav.payees': {
    hotkey: ['G', 'Y'],
    meta: { group: 'navigation', label: () => m.shortcuts_go_payees() },
  },
  'nav.chat': {
    hotkey: ['G', 'C'],
    meta: { group: 'navigation', label: () => m.shortcuts_go_chat() },
  },
  'plan.previous-month': {
    hotkey: '[',
    meta: { group: 'plan', label: () => m.plans_previous_month() },
  },
  'plan.next-month': {
    hotkey: ']',
    meta: { group: 'plan', label: () => m.plans_next_month() },
  },
  'register.add': {
    hotkey: 'Shift+N',
    meta: { group: 'register', label: () => m.transactions_add() },
  },
  'register.search': {
    hotkey: '/',
    meta: { group: 'register', label: () => m.transactions_search() },
  },
  'register.select-all': {
    hotkey: 'Mod+A',
    meta: { group: 'register', label: () => m.shortcuts_select_all() },
    // Text fields keep selecting their own text.
    options: { ignoreInputs: true },
  },
  'register.clear-selection': {
    hotkey: 'Escape',
    meta: {
      group: 'register',
      label: () => m.transactions_bulk_clear_selection(),
    },
  },
  'register.delete': {
    hotkey: 'Delete',
    meta: { group: 'register', label: () => m.shortcuts_delete_selected() },
  },
  // Mac keyboards label Backspace as "delete".
  'register.delete-alt': {
    hotkey: 'Backspace',
    meta: { group: 'register', label: () => m.shortcuts_delete_selected() },
  },
})

export const shortcutGroups = [
  { id: 'general', label: () => m.shortcuts_group_general() },
  { id: 'navigation', label: () => m.shortcuts_group_navigation() },
  { id: 'plan', label: () => m.shortcuts_group_plan() },
  { id: 'register', label: () => m.shortcuts_group_register() },
] as const

declare module '@tanstack/react-hotkeys' {
  interface Register {
    appHotkeys: typeof appHotkeys
  }
  interface HotkeyMeta {
    label?: () => string
  }
}

// Labels in the server-rendered page already match the visitor's system.
export const getPlatform = createIsomorphicFn()
  .server(() => detectPlatform(getRequestHeader('user-agent')))
  .client(() => detectPlatform())

// Single-key shortcuts can be turned off on each device (WCAG 2.1.4), for
// example for speech input, which types words as keystrokes.
const key = 'envelove.singleKeyShortcuts'
let sessionValue: boolean | undefined

function snapshot() {
  if (sessionValue !== undefined) return sessionValue
  try {
    return localStorage.getItem(key) !== 'off'
  } catch {
    return true
  }
}

export function setSingleKeyShortcuts(enabled: boolean) {
  try {
    localStorage.setItem(key, enabled ? 'on' : 'off')
    sessionValue = undefined
  } catch {
    sessionValue = enabled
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

export const useSingleKeyShortcuts = () =>
  useSyncExternalStore(subscribe, snapshot, () => true)
