import { m } from '#/paraglide/messages'
import type { AccountType } from './account.schemas'

export const accountGroups = ['cash', 'credit', 'loans', 'tracking'] as const

export type AccountGroup = (typeof accountGroups)[number]

export function accountGroupLabel(group: AccountGroup) {
  switch (group) {
    case 'cash':
      return m.accounts_group_cash()
    case 'credit':
      return m.accounts_group_credit()
    case 'loans':
      return m.accounts_group_loans()
    case 'tracking':
      return m.accounts_group_tracking()
  }
}

export function accountTypeLabel(type: AccountType) {
  switch (type) {
    case 'checking':
      return m.accounts_type_checking()
    case 'savings':
      return m.accounts_type_savings()
    case 'cash':
      return m.accounts_type_cash()
    case 'credit_card':
      return m.accounts_type_credit_card()
    case 'line_of_credit':
      return m.accounts_type_line_of_credit()
    case 'mortgage':
      return m.accounts_type_mortgage()
    case 'auto_loan':
      return m.accounts_type_auto_loan()
    case 'student_loan':
      return m.accounts_type_student_loan()
    case 'personal_loan':
      return m.accounts_type_personal_loan()
    case 'medical_debt':
      return m.accounts_type_medical_debt()
    case 'other_debt':
      return m.accounts_type_other_debt()
    case 'asset':
      return m.accounts_type_asset()
    case 'liability':
      return m.accounts_type_liability()
  }
}

// A Transfer from a Cash or Credit Account to a loan is a loan payment. Its
// paying side carries a Category, as in YNAB.
export function paysLoan(from: AccountType, to: AccountType) {
  return (
    ['cash', 'credit'].includes(accountTypeDetails[from].group) &&
    accountTypeDetails[to].group === 'loans'
  )
}

export const accountTypeDetails: Record<AccountType, { group: AccountGroup }> =
  {
    checking: { group: 'cash' },
    savings: { group: 'cash' },
    cash: { group: 'cash' },
    credit_card: { group: 'credit' },
    line_of_credit: { group: 'credit' },
    mortgage: { group: 'loans' },
    auto_loan: { group: 'loans' },
    student_loan: { group: 'loans' },
    personal_loan: { group: 'loans' },
    medical_debt: { group: 'loans' },
    other_debt: { group: 'loans' },
    asset: { group: 'tracking' },
    liability: { group: 'tracking' },
  }
