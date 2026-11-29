import { createServerFn } from '@tanstack/react-start'
import { getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { requireUser } from '#/lib/auth-session.server'
import { m } from '#/paraglide/messages'
import { transactionDateSchema } from '#/features/transactions/transaction.schemas'
import { beginConnection, disconnect, isConnected } from './openrouter.server'
import {
  answerBudgetQuestion,
  chatModels,
  chatPlan,
  chatSettings,
  saveChatSettings,
} from './chat.server'

const plan = z.object({ planId: z.string().min(1).max(256) })
// Sent instead of a translated message so the chat can tell it apart.
export const NOT_CONNECTED_ERROR = 'openrouter_not_connected'
const preview = () => Boolean(import.meta.env.DEV && process.env.SEED_EMAIL)
export const getChat = createServerFn({ method: 'GET' })
  .validator(plan)
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'no-store')
    const { id } = await requireUser()
    return {
      plan: chatPlan(id, data.planId).name,
      connected: isConnected(id),
      models: chatModels,
      ...chatSettings(id),
    }
  })
export const getAccountConnection = createServerFn({ method: 'GET' }).handler(
  async () => {
    setResponseHeader('Cache-Control', 'no-store')
    return {
      connected: isConnected((await requireUser()).id),
      preview: preview(),
    }
  },
)
export const connectOpenRouter = createServerFn({ method: 'POST' })
  .validator(plan.partial())
  .handler(async ({ data }) => {
    const { id } = await requireUser()
    if (data.planId) chatPlan(id, data.planId)
    if (preview()) throw new Error(m.chat_preview_connections_disabled())
    return beginConnection(id, data.planId)
  })
export const disconnectOpenRouter = createServerFn({ method: 'POST' }).handler(
  async () => disconnect((await requireUser()).id),
)
const settings = z.object({
  model: z.string().min(1).max(100),
  effort: z.string().min(1).max(20),
})
export const saveBudgetChatSettings = createServerFn({ method: 'POST' })
  .validator(settings)
  .handler(async ({ data }) =>
    saveChatSettings((await requireUser()).id, data.model, data.effort),
  )
export const askBudget = createServerFn({ method: 'POST' })
  .validator(
    plan.extend(settings.shape).extend({
      today: transactionDateSchema,
      threadId: z.string().min(1).max(100),
      messages: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            parts: z
              .array(
                z.object({
                  type: z.literal('text'),
                  content: z.string().max(20_000),
                }),
              )
              .max(20),
          }),
        )
        .min(1)
        .max(200),
    }),
  )
  .handler(async ({ data }) => {
    const { id } = await requireUser()
    if (preview()) throw new Error(m.chat_preview_questions_disabled())
    if (!isConnected(id)) throw new Error(NOT_CONNECTED_ERROR)
    return answerBudgetQuestion(id, data, getRequest().signal)
  })
