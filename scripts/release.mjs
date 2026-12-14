// Cuts a release: pnpm release 0.2.0
//
// Lists the commits since the last release tag as that version's notes in
// CHANGELOG.md, skipping ones that start with Test or Document, bumps
// package.json, commits, tags vX.Y.Z, pushes, and publishes the GitHub
// release that running servers check for updates.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const run = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8' }).trim()

function fail(message) {
  console.error(message)
  process.exit(1)
}

const next = process.argv[2]?.replace(/^v/, '')
if (!next || !/^\d+\.\d+\.\d+$/.test(next)) fail('Usage: pnpm release X.Y.Z')

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const previous = pkg.version
const [a, b] = [previous, next].map((v) => v.split('.').map(Number))
const newer = a.findIndex((part, i) => part !== b[i])
if (newer === -1 || b[newer] < a[newer])
  fail(`${next} must be newer than the current version, ${previous}.`)
if (run('git', 'status', '--porcelain'))
  fail('Commit or stash your changes first.')
if (run('git', 'branch', '--show-current') !== 'main')
  fail('Switch to main to release.')
run('git', 'fetch', '--quiet', 'origin', 'main')
if (run('git', 'rev-parse', 'HEAD') !== run('git', 'rev-parse', 'origin/main'))
  fail('main differs from origin/main. Pull or push until they match.')

const items = run(
  'git',
  'log',
  '--no-merges',
  '--format=%s',
  `v${previous}..HEAD`,
)
  .split('\n')
  .filter((subject) => subject && !/^(Test|Document)\b/.test(subject))
if (!items.length) fail(`No commits to release since v${previous}.`)
const bullets = items.map((item) => `- ${item}`).join('\n')

const changelog = readFileSync('CHANGELOG.md', 'utf8')
const first = changelog.search(/^## /m)
writeFileSync(
  'CHANGELOG.md',
  first === -1
    ? `${changelog.trimEnd()}\n\n## ${next}\n\n${bullets}\n`
    : `${changelog.slice(0, first)}## ${next}\n\n${bullets}\n\n${changelog.slice(first)}`,
)
pkg.version = next
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`)

const tag = `v${next}`
run(
  'git',
  'commit',
  '--quiet',
  '-m',
  `Release ${next}`,
  '--',
  'CHANGELOG.md',
  'package.json',
)
run('git', 'tag', '-a', tag, '-m', `Envelove ${next}`)
run('git', 'push', '--atomic', 'origin', 'main', tag)
const notes = `${bullets}\n\nTo upgrade, follow **Upgrade or roll back** in the README and check out \`${tag}\`.`
try {
  run(
    'gh',
    'release',
    'create',
    tag,
    '--title',
    `Envelove ${next}`,
    '--notes',
    notes,
  )
} catch {
  fail(
    `Pushed ${tag}, but could not publish its GitHub release, so servers won't offer it yet. Retry with:\n  gh release create ${tag} --title "Envelove ${next}" --notes-file <notes>`,
  )
}
console.log(`Released ${tag} with ${items.length} changes.`)
