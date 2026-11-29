import { createFileRoute } from '@tanstack/react-router'
import { BudgetChat } from '#/features/chat/budget-chat'
import { getChat } from '#/features/chat/chat.functions'
import { m } from '#/paraglide/messages'

export const Route = createFileRoute('/_authenticated/plans/$planId/chat')({
  validateSearch: (search) => ({
    connection: search.connection === 'failed' ? 'failed' : undefined,
  }),
  loader: ({ params }) => getChat({ data: params }),
  component: ChatRoute,
})
function ChatRoute() {
  const { planId } = Route.useParams()
  const { connection } = Route.useSearch()
  const { plan, connected, models, model, effort } = Route.useLoaderData()
  return (
    <BudgetChat
      key={planId}
      planId={planId}
      initialError={connection ? m.chat_connection_failed() : ''}
      plan={plan}
      connected={connected}
      models={models}
      model={model}
      effort={effort}
    />
  )
}
