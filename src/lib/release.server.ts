import changelog from '../../CHANGELOG.md?raw'

import { appVersion, notesSince, parseVersion, repository } from '#/lib/release'

export function unseenReleaseNotes(lastSeenVersion: string) {
  return notesSince(changelog, lastSeenVersion, appVersion)
}

// On unless a self-hoster sets UPDATE_CHECK=false.
const updateCheck = parseUpdateCheck(process.env.UPDATE_CHECK)

function parseUpdateCheck(value: string | undefined) {
  const trimmed = value?.trim().toLowerCase()
  if (!trimmed || trimmed === 'true') return true
  if (trimmed === 'false') return false
  throw new Error('UPDATE_CHECK must be true, false, or unset.')
}

const hour = 60 * 60 * 1000
let latest: { version: string; checkedAt: number } | null = null
let failedAt = 0
let pending: Promise<void> | null = null

// Asks GitHub for the latest published release at most once a day, or once
// an hour after a failure. Only this server calls GitHub, never browsers.
function refresh() {
  const now = Date.now()
  if (latest && now - latest.checkedAt < 24 * hour) return
  if (now - failedAt < hour) return
  pending ??= fetch(
    `https://api.github.com/repos/${repository}/releases/latest`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Envelove/${appVersion}`,
      },
      signal: AbortSignal.timeout(10_000),
    },
  )
    .then(async (response) => {
      if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
      const { tag_name } = (await response.json()) as { tag_name?: unknown }
      const version = typeof tag_name === 'string' && parseVersion(tag_name)
      if (!version) throw new Error(`Unexpected release tag ${tag_name}`)
      latest = { version: version.join('.'), checkedAt: Date.now() }
    })
    .catch((error: unknown) => {
      failedAt = Date.now()
      console.warn('Could not check for Envelove updates:', error)
    })
    .finally(() => {
      pending = null
    })
  return pending
}

// The newest published version, or null when checks are off or GitHub has
// not answered yet. Waits briefly so the first visit usually has an answer.
export async function latestVersion() {
  if (!updateCheck) return { enabled: false, version: null }
  const check = refresh()
  if (check)
    await Promise.race([check, new Promise((r) => setTimeout(r, 1500))])
  return { enabled: true, version: latest?.version ?? null }
}
