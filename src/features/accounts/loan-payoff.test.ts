import assert from 'node:assert/strict'
import test from 'node:test'
import { loanPayoff } from './loan-payoff'

// Figures YNAB's Monthly Debt Payment target showed for a Gs 50.000.000 loan
// at 12%: Gs 9.718.536 interest over 3 years at the Gs 1.670.000 payment, and
// Gs 1.894.917 and 7 months saved by paying Gs 2.000.000.
test('payoff matches YNAB for the minimum and an extra payment', () => {
  const gs = (amount: number) => amount * 1000
  const minimum = loanPayoff(gs(50_000_000), 12_000, gs(1_670_000))!
  const extra = loanPayoff(gs(50_000_000), 12_000, gs(2_000_000))!
  assert.deepEqual(
    [minimum.months, Math.round(minimum.interest / 1000)],
    [36, 9_718_536],
  )
  assert.equal(
    Math.round((minimum.interest - extra.interest) / 1000),
    1_894_917,
  )
  assert.equal(minimum.months - extra.months, 7)
})

test('a payment at or below the monthly interest never pays the loan off', () => {
  assert.equal(loanPayoff(1_000_000, 12_000, 10_000), null)
  assert.deepEqual(loanPayoff(1_000_000, 0, 300_000), {
    months: 4,
    interest: 0,
  })
})
