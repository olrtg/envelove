import { version } from '../../package.json'

// The version this build was made from; package.json is the source of truth.
export const appVersion = version

export const repository = 'olrtg/envelove'

export function releaseUrl(releaseVersion: string) {
  return `https://github.com/${repository}/releases/tag/v${releaseVersion}`
}

export const upgradeStepsUrl = `https://github.com/${repository}#upgrade-or-roll-back`

// The guide as of this build's release, so it matches the routes it serves.
export const apiGuideUrl = `https://github.com/${repository}/blob/v${appVersion}/docs/features/rest-api.md`

// Accepts X.Y.Z with an optional leading v, as in release tags.
export function parseVersion(value: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim())
  return match ? match.slice(1, 4).map(Number) : null
}

// Negative when a is older than b, positive when newer. Callers pass
// versions that parse; anything else sorts as 0.0.0.
export function compareVersions(a: string, b: string) {
  const [x, y] = [parseVersion(a) ?? [0, 0, 0], parseVersion(b) ?? [0, 0, 0]]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

// Semantic versioning: a major bump, or a minor bump while the major is 0,
// means the upgrade needs more than the README's standard steps.
export function isBreakingUpgrade(from: string, to: string) {
  const [a, b] = [parseVersion(from), parseVersion(to)]
  if (!a || !b || compareVersions(to, from) <= 0) return false
  return a[0] !== b[0] || (a[0] === 0 && a[1] !== b[1])
}

export type ReleaseNotes = { version: string; items: string[] }

// Reads "## X.Y.Z" sections of plain "- " bullets from CHANGELOG.md, newest
// first. Other headings, such as Unreleased, are skipped.
export function parseChangelog(text: string) {
  const releases: ReleaseNotes[] = []
  let current: ReleaseNotes | null = null
  for (const line of text.split('\n')) {
    const heading = /^##\s+\[?v?(\d+\.\d+\.\d+)\]?/.exec(line)
    if (heading) {
      current = { version: heading[1], items: [] }
      releases.push(current)
    } else if (line.startsWith('## ')) current = null
    else if (current && /^[-*] /.test(line))
      current.items.push(line.slice(2).trim())
    else if (current && /^\s+\S/.test(line) && current.items.length)
      current.items[current.items.length - 1] += ` ${line.trim()}`
  }
  return releases.sort((a, b) => compareVersions(b.version, a.version))
}

// Notes for every release after `seen`, up to and including `current`.
export function notesSince(text: string, seen: string, current: string) {
  return parseChangelog(text).filter(
    (release) =>
      compareVersions(release.version, seen) > 0 &&
      compareVersions(release.version, current) <= 0,
  )
}
