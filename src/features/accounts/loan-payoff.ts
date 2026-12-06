// Interest rates are thousandths of a percent, as YNAB stores them.
export const interestRateScale = 1000

// Standard amortization with monthly compounding, as YNAB computes it: the
// number of payments may be fractional, so the last one is a partial payment.
// Returns null when the payment never pays the loan off.
export function loanPayoff(owed: number, interestRate: number, payment: number) {
  if (owed <= 0) return { months: 0, interest: 0 }
  if (payment <= 0) return null
  const rate = interestRate / interestRateScale / 100 / 12
  if (rate <= 0) return { months: Math.ceil(owed / payment), interest: 0 }
  const share = (rate * owed) / payment
  if (share >= 1) return null
  const payments = -Math.log(1 - share) / Math.log(1 + rate)
  return {
    months: Math.ceil(payments - 1e-9),
    interest: Math.max(0, Math.round(payments * payment - owed)),
  }
}

// The monthly payment that pays the loan off in the given number of months.
export function loanPaymentFor(
  owed: number,
  interestRate: number,
  months: number,
) {
  if (owed <= 0 || months <= 0) return 0
  const rate = interestRate / interestRateScale / 100 / 12
  if (rate <= 0) return Math.ceil(owed / months)
  return Math.ceil((rate * owed) / (1 - (1 + rate) ** -months))
}
