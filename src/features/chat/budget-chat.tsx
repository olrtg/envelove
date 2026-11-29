import { Fragment, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useChat } from '@tanstack/ai-react'
import type { UIMessage } from '@tanstack/ai-react'
import { TextPart } from '@tanstack/ai-react/ui'
import type { ReasoningLevel } from '@tanstack/ai'
import {
  ArrowUp,
  Check,
  ChevronDown,
  CircleCheck,
  Copy,
  LoaderCircle,
  MessageCircle,
  RotateCw,
  ShieldCheck,
  SquarePen,
  Square,
} from 'lucide-react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '#/components/ui/alert'
import { Bubble, BubbleContent } from '#/components/ui/bubble'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from '#/components/ui/input-group'
import { Marker, MarkerContent } from '#/components/ui/marker'
import { Message, MessageContent, MessageFooter } from '#/components/ui/message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '#/components/ui/message-scroller'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#/components/ui/tooltip'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '#/components/ui/trace'
import { useAmountsHidden } from '#/hooks/use-amount-privacy'
import { getLocalDate } from '#/features/transactions/transaction-money'
import { askBudget, saveBudgetChatSettings } from './chat.functions'

type ChatModel = {
  id: string
  name: string
  provider: string
  price: readonly [number, number]
  efforts: ReadonlyArray<ReasoningLevel>
}
type Settings = { model: string; effort: string }

const suggestions = [
  'Where did I spend the most this month?',
  'How does my spending compare to last month?',
  'Which categories grew the most since last month?',
]
const effortNames: Record<ReasoningLevel, string> = {
  off: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
}
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 3,
}).format
const textOf = (message: Pick<UIMessage, 'parts'>) =>
  message.parts
    .flatMap((part) => (part.type === 'text' ? [part.content] : []))
    .join('\n')
// Hide amounts masks every figure; years and dates stay readable.
const maskAmounts = (text: string, hidden: boolean) =>
  hidden
    ? text.replace(/\b\d{4}-\d{2}(?:-\d{2})?\b|\d(?:[\d.,]*\d)?/g, (n) =>
        /^(19|20)\d\d(-|$)/.test(n) ? n : '••••',
      )
    : text

export function BudgetChat({
  planId,
  plan,
  connected,
  initialError,
  models,
  model,
  effort,
}: {
  planId: string
  plan: string
  connected: boolean
  initialError: string
  models: ReadonlyArray<ChatModel>
  model: string
  effort: string
}) {
  const navigate = useNavigate()
  const hidden = useAmountsHidden()
  const [draft, setDraft] = useState('')
  const [connectionError, setConnectionError] = useState(initialError)
  const [settings, setSettings] = useState<Settings>({ model, effort })
  const [threadId] = useState(() => crypto.randomUUID())
  const { messages, sendMessage, status, error, stop, reload, clear } = useChat(
    {
      threadId,
      forwardedProps: settings,
      fetcher: ({ messages: history, data, threadId: thread }, { signal }) =>
        askBudget({
          signal,
          data: {
            planId,
            today: getLocalDate(),
            threadId: thread,
            model: String(data?.model),
            effort: String(data?.effort),
            messages: history.flatMap(({ role, ...message }) =>
              role === 'user' || role === 'assistant'
                ? [
                    {
                      role,
                      parts: [
                        { type: 'text' as const, content: textOf(message) },
                      ],
                    },
                  ]
                : [],
            ),
          },
        }),
    },
  )
  const busy = status === 'submitted' || status === 'streaming'
  const current = models.find((m) => m.id === settings.model) ?? models[0]
  const last = messages.at(-1)
  const waiting =
    busy &&
    (last?.role !== 'assistant' ||
      !last.parts.some((p) => p.type === 'text' || p.type === 'thinking'))

  function choose(next: Settings) {
    setSettings(next)
    void saveBudgetChatSettings({ data: next })
      .then(setSettings)
      .catch(() => {
        // The choice still applies to this chat; it is only not remembered.
      })
  }
  function chooseModel(id: string) {
    const efforts = models.find((m) => m.id === id)?.efforts ?? ['off']
    // Keep the effort across models, unless the last model had no effort to keep.
    const wanted = current.efforts.length > 1 ? settings.effort : 'low'
    choose({
      model: id,
      effort: efforts.includes(wanted as ReasoningLevel)
        ? wanted
        : efforts.includes('low')
          ? 'low'
          : efforts[0],
    })
  }
  async function send(text: string) {
    if (!connected) {
      await navigate({ to: '/settings', search: { fromChat: planId } })
      return
    }
    if (!text.trim() || busy) return
    setDraft('')
    setConnectionError('')
    await sendMessage(text.trim())
  }

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] min-h-96 flex-col px-4 pb-4 md:h-dvh md:px-10 md:pt-16 md:pb-7">
      <header className="flex items-end justify-between gap-2 border-b py-4">
        <div>
          <p className="text-xs text-muted-foreground">{plan}</p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Budget chat
          </h1>
        </div>
        {messages.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              stop()
              clear()
            }}
          >
            <SquarePen data-icon="inline-start" />
            New chat
          </Button>
        )}
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3">
        <div className="min-h-0 flex-1">
          {messages.length === 0 ? (
            <Empty className="h-full px-0">
              <EmptyHeader>
                <EmptyMedia
                  variant="icon"
                  className="size-12 rounded-2xl bg-primary/10 text-primary"
                >
                  <MessageCircle className="size-6!" />
                </EmptyMedia>
                <EmptyTitle className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                  Where did my money go?
                </EmptyTitle>
                <EmptyDescription>
                  Ask about this month’s spending and how it compares with last
                  month.
                </EmptyDescription>
              </EmptyHeader>
              {!connected && (
                <EmptyContent>
                  <Button asChild>
                    <Link to="/settings" search={{ fromChat: planId }}>
                      Connect OpenRouter
                    </Link>
                  </Button>
                  <EmptyDescription>
                    Questions use your own OpenRouter account and credits.
                  </EmptyDescription>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <MessageScrollerProvider autoScroll>
              <MessageScroller>
                <MessageScrollerViewport>
                  <MessageScrollerContent
                    className="gap-6 py-5"
                    role="log"
                    aria-label="Budget conversation"
                    aria-busy={busy}
                  >
                    {messages.map((message) => (
                      <MessageScrollerItem
                        key={message.id}
                        messageId={message.id}
                        scrollAnchor={message.role === 'user'}
                      >
                        {message.role === 'user' ? (
                          <Message align="end">
                            <MessageContent>
                              <Bubble align="end" variant="muted">
                                <BubbleContent className="whitespace-pre-wrap">
                                  {maskAmounts(textOf(message), hidden)}
                                </BubbleContent>
                              </Bubble>
                            </MessageContent>
                          </Message>
                        ) : (
                          <Reply
                            message={message}
                            hidden={hidden}
                            streaming={busy && message === last}
                            onRetry={
                              !busy && message === last
                                ? () => void reload()
                                : undefined
                            }
                          />
                        )}
                      </MessageScrollerItem>
                    ))}
                    {waiting && (
                      <MessageScrollerItem messageId="waiting">
                        <Marker>
                          <LoaderCircle className="animate-spin" />
                          <MarkerContent className="shimmer motion-reduce:shimmer-none">
                            Reading your spending…
                          </MarkerContent>
                        </Marker>
                      </MessageScrollerItem>
                    )}
                    {error && !busy && (
                      <MessageScrollerItem messageId="error">
                        <Alert variant="destructive">
                          <AlertTitle>No answer received</AlertTitle>
                          <AlertDescription>
                            {error.message.includes('Connect OpenRouter')
                              ? 'Connect OpenRouter in Account settings, then try again.'
                              : 'Check your OpenRouter connection and credits, then try again.'}
                          </AlertDescription>
                          <AlertAction>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void reload()}
                            >
                              <RotateCw data-icon="inline-start" />
                              Retry
                            </Button>
                          </AlertAction>
                        </Alert>
                      </MessageScrollerItem>
                    )}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          )}
        </div>
        {connectionError && (
          <Alert variant="destructive">
            <AlertTitle>{connectionError}</AlertTitle>
          </Alert>
        )}
        {messages.length === 0 && (
          <div
            className="flex scroll-fade-x gap-2 overflow-x-auto overscroll-x-contain no-scrollbar sm:flex-wrap sm:justify-center"
            aria-label="Suggested questions"
          >
            {suggestions.map((suggestion) => (
              <Button
                key={suggestion}
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => void send(suggestion)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void send(draft)
          }}
        >
          {/* Only the send button is ever disabled here; it should not dim the whole field. */}
          <InputGroup className="bg-card shadow-xs has-disabled:bg-card has-disabled:opacity-100 dark:has-disabled:bg-input/30">
            <InputGroupTextarea
              aria-label="Budget question"
              maxLength={2000}
              rows={2}
              placeholder="Ask about your spending…"
              className="max-h-40 min-h-14 p-3"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <InputGroupAddon align="block-end" className="gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <InputGroupButton
                    size="sm"
                    variant="ghost"
                    className="text-foreground"
                    aria-label={`Model: ${current.name}`}
                  >
                    {current.name}
                    <ChevronDown />
                  </InputGroupButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                  <DropdownMenuRadioGroup
                    value={current.id}
                    onValueChange={chooseModel}
                  >
                    {[...new Set(models.map((m) => m.provider))].map(
                      (provider, index) => (
                        <Fragment key={provider}>
                          {index > 0 && <DropdownMenuSeparator />}
                          <DropdownMenuGroup>
                            <DropdownMenuLabel>{provider}</DropdownMenuLabel>
                            {models
                              .filter((item) => item.provider === provider)
                              .map((item) => (
                                <DropdownMenuRadioItem
                                  key={item.id}
                                  value={item.id}
                                >
                                  <span className="flex flex-col">
                                    {item.name}
                                    <span className="text-xs text-muted-foreground">
                                      {usd(item.price[0])} in ·{' '}
                                      {usd(item.price[1])} out per 1M tokens
                                    </span>
                                  </span>
                                </DropdownMenuRadioItem>
                              ))}
                          </DropdownMenuGroup>
                        </Fragment>
                      ),
                    )}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              {current.efforts.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <InputGroupButton
                      size="sm"
                      variant="ghost"
                      className="text-foreground"
                      aria-label={`Thinking effort: ${effortNames[settings.effort as ReasoningLevel]}`}
                    >
                      <span className="text-muted-foreground max-sm:hidden">
                        Effort
                      </span>
                      {effortNames[settings.effort as ReasoningLevel]}
                      <ChevronDown />
                    </InputGroupButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-40">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Thinking effort</DropdownMenuLabel>
                      <DropdownMenuRadioGroup
                        value={settings.effort}
                        onValueChange={(next) =>
                          choose({ model: current.id, effort: next })
                        }
                      >
                        {current.efforts.map((level) => (
                          <DropdownMenuRadioItem key={level} value={level}>
                            {effortNames[level]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {busy ? (
                <InputGroupButton
                  size="icon-sm"
                  variant="default"
                  className="ml-auto rounded-full"
                  aria-label="Stop answer"
                  onClick={stop}
                >
                  <Square className="fill-current" />
                </InputGroupButton>
              ) : (
                <InputGroupButton
                  type="submit"
                  size="icon-sm"
                  variant="default"
                  className="ml-auto rounded-full"
                  disabled={!draft.trim()}
                  aria-label="Send question"
                >
                  <ArrowUp />
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
        </form>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" />
          Read-only. Sending shares recent chat and two months of category
          totals with OpenRouter and the model’s provider.
        </p>
      </div>
    </main>
  )
}

function Reply({
  message,
  hidden,
  streaming,
  onRetry,
}: {
  message: UIMessage
  hidden: boolean
  streaming: boolean
  onRetry?: () => void
}) {
  const [copied, setCopied] = useState(false)
  const thinking = message.parts.flatMap((part) =>
    part.type === 'thinking' ? [part.content] : [],
  )
  const text = textOf(message)
  if (!thinking.length && !text) return null
  return (
    <Message>
      <MessageContent className="gap-3">
        {thinking.length > 0 && (
          <Trace>
            {thinking.map((content, index) => (
              <Reasoning
                key={index}
                text={maskAmounts(content, hidden)}
                running={streaming && !text && index === thinking.length - 1}
              />
            ))}
          </Trace>
        )}
        {text && (
          <TextPart
            content={maskAmounts(text, hidden)}
            className="text-sm leading-relaxed [&_a]:underline [&_code]:font-mono [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_strong]:font-semibold [&>*+*]:mt-2"
          />
        )}
        {!streaming && text && (
          <MessageFooter className="-ml-2 gap-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={copied ? 'Copied' : 'Copy answer'}
                  onClick={() => {
                    void navigator.clipboard.writeText(text).then(() => {
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    })
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{copied ? 'Copied' : 'Copy'}</TooltipContent>
            </Tooltip>
            {onRetry && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Ask again"
                    onClick={onRetry}
                  >
                    <RotateCw />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Ask again</TooltipContent>
              </Tooltip>
            )}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  )
}

function Reasoning({ text, running }: { text: string; running: boolean }) {
  const [open, setOpen] = useState<boolean>()
  const line = (
    <TraceLine status={running ? 'running' : undefined}>
      <TraceIcon>
        {running ? <LoaderCircle className="animate-spin" /> : <CircleCheck />}
      </TraceIcon>
      <TraceTitle>{running ? 'Thinking' : 'Thought'}</TraceTitle>
    </TraceLine>
  )
  if (!text.trim()) return line
  return (
    <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="text-sm whitespace-pre-wrap">
        {text}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
