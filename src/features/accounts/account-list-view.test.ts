import assert from 'node:assert/strict'
import test from 'node:test'
import { isAssetAccount, sortAccounts } from './account-list-view'

// In creation order, as the accounts query returns them.
const accounts = [
  { name: 'GNB Mastercard', workingBalance: -3_149_589_000 },
  { name: 'cash', workingBalance: 82_950_000 },
  { name: 'Car', workingBalance: -44_435_451_000 },
  { name: 'Account 10', workingBalance: 0 },
  { name: 'Account 2', workingBalance: 0 },
  { name: 'Familiar', workingBalance: 9_793_118_000 },
]
const names = (list: typeof accounts) => list.map((a) => a.name)

test('name sort ignores case and orders numbers naturally', () => {
  assert.deepEqual(names(sortAccounts(accounts, 'name')), [
    'Account 2',
    'Account 10',
    'Car',
    'cash',
    'Familiar',
    'GNB Mastercard',
  ])
})

test('balance sort puts the largest amounts first, debts included', () => {
  assert.deepEqual(names(sortAccounts(accounts, 'balance')), [
    'Car',
    'Familiar',
    'GNB Mastercard',
    'cash',
    'Account 2',
    'Account 10',
  ])
})

test('creation sort keeps the query order', () => {
  assert.deepEqual(names(sortAccounts(accounts, 'created')), names(accounts))
})

test('cash accounts and assets are assets; credit, loans, and liabilities are debts', () => {
  assert.deepEqual(
    (
      [
        'checking',
        'savings',
        'cash',
        'asset',
        'credit_card',
        'auto_loan',
        'liability',
      ] as const
    ).map(isAssetAccount),
    [true, true, true, true, false, false, false],
  )
})
