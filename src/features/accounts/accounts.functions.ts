import { historyInput } from '#/features/history/history.schemas'
import { captureAction } from '#/features/history/history.server'
import { savedAction } from '#/features/history/history-state'
import { createServerFn } from '@tanstack/react-start'
import {
  setResponseHeader,
  setResponseStatus,
} from '@tanstack/react-start/server'

import { requireUser } from '#/lib/auth-session.server'
import { m } from '#/paraglide/messages'

import {
  accountPlanIdSchema,
  createAccountSchema,
  listAccountsSchema,
  pairLoanSchema,
  updateAccountSchema,
} from './account.schemas'
import {
  findAccountsByPlanOwner,
  findLoanCategoryOptions,
  insertOwnedAccount,
  pairOwnedLoan,
  updateOwnedAccount,
} from './accounts.server'

export const listAccounts = createServerFn({ method: 'GET' })
  .validator(listAccountsSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    return findAccountsByPlanOwner({ ...data, ownerId: user.id })
  })

export const listLoanCategoryOptions = createServerFn({ method: 'GET' })
  .validator(accountPlanIdSchema)
  .handler(async ({ data }) => {
    const user = await requireUser()
    setResponseHeader('Cache-Control', 'no-store')
    return findLoanCategoryOptions({ ...data, ownerId: user.id })
  })

const createAccountRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(createAccountSchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'createAccount', data, () => {
      const account = insertOwnedAccount({ ownerId: user.id, ...data })

      if (!account) {
        setResponseStatus(404)
        throw new Error(m.plans_not_found())
      }

      return account
    })
  })

const updateAccountRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(updateAccountSchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'updateAccount', data, () => {
      const account = updateOwnedAccount({ ownerId: user.id, ...data })

      if (!account) {
        setResponseStatus(404)
        throw new Error(m.accounts_not_found())
      }

      return account
    })
  })

const pairLoanRequest = createServerFn({ method: 'POST' })
  .validator(historyInput(pairLoanSchema))
  .handler(async ({ data: input }) => {
    const user = await requireUser()
    const { value: data, ...request } = input
    return captureAction(user.id, request, 'pairLoan', data, () => {
      const result = pairOwnedLoan({ ownerId: user.id, ...data })
      if (!result) {
        setResponseStatus(404)
        throw new Error(m.accounts_not_found())
      }
      return result
    })
  })

export const createAccount = savedAction(createAccountRequest)

export const pairLoan = savedAction(pairLoanRequest)

export const updateAccount = savedAction(updateAccountRequest)
