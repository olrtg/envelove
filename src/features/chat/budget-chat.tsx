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
import { createId } from '#/lib/id'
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
import {
  NOT_CONNECTED_ERROR,
  askBudget,
  saveBudgetChatSettings,
} from './chat.functions'
import { m } from '#/paraglide/messages'

type ChatModel = {
  id: string
  name: string
  provider: string
  price: readonly [number, number]
  efforts: ReadonlyArray<ReasoningLevel>
}
type Settings = { model: string; effort: string }

const suggestions = () => [
  m.chat_prompt_top_spending(),
  m.chat_prompt_compare_last_month(),
  m.chat_prompt_grew_most(),
]
const effortName = (level: ReasoningLevel) =>
  ({
    off: m.chat_effort_off,
    minimal: m.chat_effort_minimal,
    low: m.chat_effort_low,
    medium: m.chat_effort_medium,
    high: m.chat_effort_high,
    xhigh: m.chat_effort_xhigh,
    max: m.chat_effort_max,
  })[level]()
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
  const [threadId] = useState(createId)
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
  const current = models.find((item) => item.id === settings.model) ?? models[0]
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
    const efforts = models.find((item) => item.id === id)?.efforts ?? ['off']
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
            {m.chat_title()}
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
            {m.chat_new()}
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
                  {m.chat_empty_title()}
                </EmptyTitle>
                <EmptyDescription>
                  {m.chat_empty_description()}
                </EmptyDescription>
              </EmptyHeader>
              {!connected && (
                <EmptyContent>
                  <Button asChild>
                    <Link to="/settings" search={{ fromChat: planId }}>
                      {m.chat_connect()}
                    </Link>
                  </Button>
                  <EmptyDescription>
                    {m.chat_own_account_note()}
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
                    aria-label={m.chat_conversation_label()}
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
                            {m.chat_reading_spending()}
                          </MarkerContent>
                        </Marker>
                      </MessageScrollerItem>
                    )}
                    {error && !busy && (
                      <MessageScrollerItem messageId="error">
                        <Alert variant="destructive">
                          <AlertTitle>{m.chat_no_answer_title()}</AlertTitle>
                          <AlertDescription>
                            {error.message === NOT_CONNECTED_ERROR
                              ? m.chat_no_answer_not_connected()
                              : m.chat_no_answer_check_credits()}
                          </AlertDescription>
                          <AlertAction>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void reload()}
                            >
                              <RotateCw data-icon="inline-start" />
                              {m.chat_retry()}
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
            aria-label={m.chat_suggested_questions()}
          >
            {suggestions().map((suggestion) => (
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
              aria-label={m.chat_question_label()}
              maxLength={2000}
              rows={2}
              placeholder={m.chat_question_placeholder()}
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
                    aria-label={m.chat_model_label({ model: current.name })}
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
                    {[...new Set(models.map((item) => item.provider))].map(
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
                                      {m.chat_model_price({
                                        input: usd(item.price[0]),
                                        output: usd(item.price[1]),
                                      })}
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
                      aria-label={m.chat_effort_label({
                        effort: effortName(settings.effort as ReasoningLevel),
                      })}
                    >
                      <span className="text-muted-foreground max-sm:hidden">
                        {m.chat_effort()}
                      </span>
                      {effortName(settings.effort as ReasoningLevel)}
                      <ChevronDown />
                    </InputGroupButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-40">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>
                        {m.chat_thinking_effort()}
                      </DropdownMenuLabel>
                      <DropdownMenuRadioGroup
                        value={settings.effort}
                        onValueChange={(next) =>
                          choose({ model: current.id, effort: next })
                        }
                      >
                        {current.efforts.map((level) => (
                          <DropdownMenuRadioItem key={level} value={level}>
                            {effortName(level)}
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
                  aria-label={m.chat_stop()}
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
                  aria-label={m.chat_send()}
                >
                  <ArrowUp />
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
        </form>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" />
          {m.chat_privacy_note()}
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
            {window.isSecureContext && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={copied ? m.chat_copied() : m.chat_copy_answer()}
                    onClick={() => {
                      // eslint-disable-next-line no-restricted-syntax -- guarded by isSecureContext above
                      void navigator.clipboard.writeText(text).then(() => {
                        setCopied(true)
                        setTimeout(() => setCopied(false), 2000)
                      })
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {copied ? m.chat_copied() : m.chat_copy()}
                </TooltipContent>
              </Tooltip>
            )}
            {onRetry && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={m.chat_ask_again()}
                    onClick={onRetry}
                  >
                    <RotateCw />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{m.chat_ask_again()}</TooltipContent>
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
      <TraceTitle>{running ? m.chat_thinking() : m.chat_thought()}</TraceTitle>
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
