import { useState } from 'react'
import {
  ClientOnly,
  createFileRoute,
  Link,
  useRouter,
} from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  KeyRound,
  Link2,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#/components/ui/input-group'
import {
  createApiKey,
  deleteApiKey,
  listApiKeys,
} from '#/features/api-keys/api-keys.functions'
import { Badge } from '#/components/ui/badge'
import {
  Card,
  CardHeader,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  CardFooter,
} from '#/components/ui/card'
import {
  connectOpenRouter,
  disconnectOpenRouter,
  getAccountConnection,
} from '#/features/chat/chat.functions'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group'
import { Checkbox } from '#/components/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#/components/ui/field'
import {
  setSingleKeyShortcuts,
  useSingleKeyShortcuts,
} from '#/features/shortcuts/app-hotkeys'
import { saveAccountLocale } from '#/lib/locale.functions'
import {
  apiGuideUrl,
  appVersion,
  isBreakingUpgrade,
  compareVersions,
  releaseUrl,
  upgradeStepsUrl,
} from '#/lib/release'
import { getLatestVersion } from '#/lib/release.functions'
import { setTheme, themes, userTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { saveAccountTheme } from '#/lib/theme.functions'
import { m } from '#/paraglide/messages'
import { getLocale, locales, setLocale } from '#/paraglide/runtime'
import type { Locale } from '#/paraglide/runtime'

// Each language is named in itself so anyone can find their own.
const localeNames: Record<Locale, string> = { en: 'English', es: 'Español' }

export const Route = createFileRoute('/_authenticated/settings')({
  validateSearch: (search): { fromChat?: string; connection?: 'failed' } => ({
    fromChat:
      typeof search.fromChat === 'string' && search.fromChat.length <= 256
        ? search.fromChat
        : undefined,
    connection: search.connection === 'failed' ? 'failed' : undefined,
  }),
  loader: async () => {
    const [connection, apiKeys, latest] = await Promise.all([
      getAccountConnection(),
      listApiKeys(),
      getLatestVersion(),
    ])
    return { ...connection, apiKeys, latest }
  },
  component: AccountSettings,
})

function AccountSettings() {
  const { connected, preview } = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const { fromChat, connection } = Route.useSearch()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(
    connection === 'failed' ? m.settings_connection_failed() : '',
  )
  async function update() {
    setBusy(true)
    setError('')
    try {
      if (connected) {
        await disconnectOpenRouter()
        await router.invalidate()
      } else
        window.location.assign(
          await connectOpenRouter({ data: { planId: fromChat } }),
        )
    } catch {
      setError(m.settings_update_failed())
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-5 sm:p-10 md:pt-20">
      <header className="flex flex-col gap-1 border-b pb-5">
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          {m.settings_title()}
        </h1>
      </header>
      <LanguageSection />
      <AppearanceSection />
      <KeyboardSection />
      <section
        aria-labelledby="connections-title"
        className="flex flex-col gap-4"
      >
        <div>
          <h2
            id="connections-title"
            className="font-heading text-xl font-semibold"
          >
            {m.settings_ai_title()}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {m.settings_ai_description()}
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
              <span className="flex items-center gap-2">
                <Link2 aria-hidden="true" className="size-4 text-primary" />
                OpenRouter
              </span>
            </CardTitle>
            <CardDescription>
              {m.settings_openrouter_description()}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary">
                {connected
                  ? m.settings_connected()
                  : m.settings_not_connected()}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {connected ? (
              <>
                {m.settings_disconnect_note_before()}{' '}
                <a
                  href="https://openrouter.ai/settings/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  {m.settings_openrouter_key_settings()}
                </a>
                .
              </>
            ) : (
              m.settings_authorize_note()
            )}
          </CardContent>
          <CardFooter className="flex flex-wrap justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {preview
                ? m.settings_preview_disabled()
                : m.settings_shares_data()}
            </p>
            <Button
              disabled={busy || preview}
              variant={connected ? 'outline' : 'default'}
              onClick={() => void update()}
            >
              {connected ? m.settings_disconnect() : m.settings_connect()}
              {!connected && <ArrowUpRight data-icon="inline-end" />}
            </Button>
          </CardFooter>
        </Card>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
      <ApiKeysSection />
      <AboutSection />
      {fromChat && (
        <Link
          to="/plans/$planId/chat"
          params={{ planId: fromChat }}
          search={{ connection: undefined }}
          className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {m.settings_back_to_chat()}
        </Link>
      )}
    </main>
  )
}

function AboutSection() {
  const { latest } = Route.useLoaderData()
  const update =
    latest.version && compareVersions(latest.version, appVersion) > 0
      ? latest.version
      : null
  return (
    <section aria-labelledby="about-title" className="flex flex-col gap-4">
      <h2 id="about-title" className="font-heading text-xl font-semibold">
        {m.settings_about_title()}
      </h2>
      <Card>
        <CardHeader>
          <CardTitle>
            {m.settings_about_version({ version: appVersion })}
          </CardTitle>
          <CardDescription>
            <a
              href={releaseUrl(appVersion)}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {m.settings_about_release_notes()}
            </a>
          </CardDescription>
          {latest.version && (
            <CardAction>
              <Badge variant={update ? 'default' : 'secondary'}>
                {update
                  ? m.settings_update_available({ version: update })
                  : m.settings_up_to_date()}
              </Badge>
            </CardAction>
          )}
        </CardHeader>
        {update && (
          <>
            <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
              <p>{m.settings_update_description({ version: update })}</p>
              {isBreakingUpgrade(appVersion, update) && (
                <p className="text-foreground">
                  {m.settings_update_breaking()}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex flex-wrap justify-end gap-3">
              <Button variant="outline" asChild>
                <a href={upgradeStepsUrl} target="_blank" rel="noreferrer">
                  {m.settings_update_steps()}
                </a>
              </Button>
              <Button asChild>
                <a href={releaseUrl(update)} target="_blank" rel="noreferrer">
                  {m.settings_update_view()}
                  <ArrowUpRight data-icon="inline-end" />
                </a>
              </Button>
            </CardFooter>
          </>
        )}
        {!latest.enabled && (
          <CardContent className="text-sm text-muted-foreground">
            {m.settings_update_check_off()}
          </CardContent>
        )}
      </Card>
    </section>
  )
}

function ApiKeysSection() {
  const { apiKeys } = Route.useLoaderData()
  const router = useRouter()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  async function create(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError('')
    try {
      const { key } = await createApiKey({ data: { name } })
      setCreated(key)
      setCopied(false)
      setName('')
      await router.invalidate()
    } catch {
      setError(m.settings_api_create_failed())
    } finally {
      setBusy(false)
    }
  }
  const dates = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' })
  return (
    <section aria-labelledby="api-keys-title" className="flex flex-col gap-4">
      <div>
        <h2 id="api-keys-title" className="font-heading text-xl font-semibold">
          {m.settings_api_title()}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {m.settings_api_description()}{' '}
          <a
            href={apiGuideUrl}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            {m.settings_api_guide()}
          </a>
        </p>
      </div>
      {created ? (
        <Card>
          <CardHeader>
            <CardTitle>{m.settings_api_created_title()}</CardTitle>
            <CardDescription>
              {m.settings_api_created_description()}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InputGroup>
              <InputGroupInput
                readOnly
                aria-label={m.settings_api_key_label()}
                className="font-mono text-xs"
                value={created}
                onFocus={(event) => event.currentTarget.select()}
              />
              {window.isSecureContext && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label={
                      copied ? m.settings_api_copied() : m.settings_api_copy()
                    }
                    size="icon-xs"
                    onClick={() => {
                      // eslint-disable-next-line no-restricted-syntax -- guarded by isSecureContext above
                      void navigator.clipboard
                        .writeText(created)
                        .then(() => setCopied(true))
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </CardContent>
          <CardFooter className="justify-end">
            <Button onClick={() => setCreated(null)}>{m.common_done()}</Button>
          </CardFooter>
        </Card>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => void create(event)}
        >
          <Field className="w-full max-w-xs">
            <FieldLabel htmlFor="api-key-name">
              {m.settings_api_name_label()}
            </FieldLabel>
            <Input
              id="api-key-name"
              maxLength={32}
              placeholder={m.settings_api_name_placeholder()}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy || !name.trim()}>
            <KeyRound data-icon="inline-start" />
            {m.settings_api_create()}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {apiKeys.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {m.settings_api_empty()}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {apiKeys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex flex-wrap items-baseline gap-x-2 font-medium">
                  <span className="wrap-anywhere">{key.name}</span>
                  {key.start && (
                    <code className="font-mono text-xs text-muted-foreground">
                      {key.start}…
                    </code>
                  )}
                </p>
                {/* Dates follow the browser's time zone, not the server's. */}
                <ClientOnly>
                  <p className="text-xs text-muted-foreground">
                    {m.settings_api_created_on({
                      date: dates.format(key.createdAt),
                    })}
                    {' · '}
                    {key.lastUsedAt
                      ? m.settings_api_last_used({
                          date: dates.format(key.lastUsedAt),
                        })
                      : m.settings_api_never_used()}
                  </p>
                </ClientOnly>
              </div>
              <RevokeApiKey id={key.id} name={key.name} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function RevokeApiKey({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function revoke() {
    setBusy(true)
    setError('')
    try {
      await deleteApiKey({ data: { id } })
      await router.invalidate()
      setOpen(false)
    } catch {
      setError(m.settings_api_revoke_failed())
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setOpen(next)
          setError('')
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm">
          {m.settings_api_revoke()}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {m.settings_api_revoke_title({ name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {m.settings_api_revoke_description()}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {m.common_cancel()}
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void revoke()}
          >
            {m.settings_api_revoke()}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const themeOptions = [
  { value: 'light', icon: Sun, label: () => m.settings_theme_light() },
  { value: 'dark', icon: Moon, label: () => m.settings_theme_dark() },
  { value: 'system', icon: Monitor, label: () => m.settings_theme_system() },
] as const

function AppearanceSection() {
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const [theme, setLocalTheme] = useState(userTheme(user.theme))
  const [error, setError] = useState('')
  async function change(next: Theme) {
    const previous = theme
    setLocalTheme(next)
    setTheme(next)
    setError('')
    try {
      await saveAccountTheme({ data: { theme: next } })
      await router.invalidate()
    } catch {
      setLocalTheme(previous)
      setTheme(previous)
      setError(m.settings_theme_failed())
    }
  }
  return (
    <section aria-labelledby="appearance-title" className="flex flex-col gap-4">
      <div>
        <h2
          id="appearance-title"
          className="font-heading text-xl font-semibold"
        >
          {m.settings_theme_title()}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {m.settings_theme_description()}
        </p>
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        value={theme}
        aria-label={m.settings_theme_label()}
        onValueChange={(value) => {
          const next = themes.find((item) => item === value)
          if (next && next !== theme) void change(next)
        }}
      >
        {themeOptions.map(({ value, icon: Icon, label }) => (
          <ToggleGroupItem key={value} value={value} className="px-3">
            <Icon data-icon="inline-start" />
            {label()}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}

function KeyboardSection() {
  const enabled = useSingleKeyShortcuts()
  return (
    <section aria-labelledby="keyboard-title" className="flex flex-col gap-4">
      <div>
        <h2 id="keyboard-title" className="font-heading text-xl font-semibold">
          {m.shortcuts_title()}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {m.shortcuts_settings_description()}
        </p>
      </div>
      <Field className="items-start" orientation="horizontal">
        <Checkbox
          aria-describedby="single-key-shortcuts-description"
          checked={enabled}
          id="single-key-shortcuts"
          onCheckedChange={(checked) => setSingleKeyShortcuts(checked === true)}
        />
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="single-key-shortcuts">
            {m.shortcuts_settings_single_key()}
          </FieldLabel>
          <FieldDescription id="single-key-shortcuts-description">
            {m.shortcuts_settings_single_key_description()}
          </FieldDescription>
        </div>
      </Field>
    </section>
  )
}

function LanguageSection() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change(value: string) {
    const locale = locales.find((item) => item === value)
    if (!locale || locale === getLocale()) return
    setBusy(true)
    setError('')
    try {
      await saveAccountLocale({ data: { locale } })
      // Reloads the page so the server renders it in the new language.
      void setLocale(locale)
    } catch {
      setError(m.settings_language_failed())
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby="language-title" className="flex flex-col gap-4">
      <div>
        <h2 id="language-title" className="font-heading text-xl font-semibold">
          {m.settings_language_title()}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {m.settings_language_description()}
        </p>
      </div>
      <Select
        value={getLocale()}
        disabled={busy}
        onValueChange={(value) => void change(value)}
      >
        <SelectTrigger
          aria-label={m.settings_language_label()}
          className="w-48"
        >
          <SelectValue>{localeNames[getLocale()]}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          <SelectGroup>
            {locales.map((locale) => (
              <SelectItem key={locale} value={locale} lang={locale}>
                {localeNames[locale]}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
