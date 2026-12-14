import assert from 'node:assert/strict'
import test from 'node:test'

import { compareVersions, isBreakingUpgrade, notesSince } from './release'

test('versions compare numerically, not as text', () => {
  assert.ok(compareVersions('0.10.0', '0.9.0') > 0)
  assert.ok(compareVersions('v1.0.0', '0.99.99') > 0)
  assert.equal(compareVersions('v0.2.0', '0.2.0'), 0)
})

test('a minor bump is breaking only while the major version is 0', () => {
  assert.equal(isBreakingUpgrade('0.1.3', '0.2.0'), true)
  assert.equal(isBreakingUpgrade('0.1.0', '0.1.4'), false)
  assert.equal(isBreakingUpgrade('1.2.0', '1.3.0'), false)
  assert.equal(isBreakingUpgrade('1.9.0', '2.0.0'), true)
  assert.equal(isBreakingUpgrade('0.2.0', '0.1.0'), false)
})

const changelog = `# Changelog

Intro text with - a dash.

## Unreleased

- Not out yet

## 0.10.0 - 2027-02-01

- Ten
  continues here

## [0.9.0]

- Nine

## 0.2.0

- Two
* Two again
`

test('notes cover releases after the seen version up to the running one', () => {
  assert.deepEqual(notesSince(changelog, '0.2.0', '0.10.0'), [
    { version: '0.10.0', items: ['Ten continues here'] },
    { version: '0.9.0', items: ['Nine'] },
  ])
  assert.deepEqual(notesSince(changelog, '0.1.0', '0.2.0'), [
    { version: '0.2.0', items: ['Two', 'Two again'] },
  ])
  assert.deepEqual(notesSince(changelog, '0.10.0', '0.10.0'), [])
})
