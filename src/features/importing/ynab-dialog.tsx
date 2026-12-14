import { useState } from 'react'
import { useAmountsHidden } from '#/hooks/use-amount-privacy'
import { useServerFn } from '@tanstack/react-start'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { countryCodes, getCountryProfile } from '#/lib/country-profiles'
import type { CountryCode } from '#/lib/country-profiles'
import { importYnab } from './ynab.functions'
import { prepareYnabSnapshot } from './ynab-snapshot'
import { maxSnapshotBytes, UploadTooLargeError } from './ynab-limits'
import { readYnabExport } from './ynab-export'
import type { NativeExport } from './ynab-export'
import { ExportOptions } from './ynab-export-options'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'

const numbers = () =>
  ({
    accounts: m.importing_count_accounts(),
    payees: m.importing_count_payees(),
    categories: m.importing_count_categories(),
    transactions: m.importing_count_transactions(),
    transfers: m.importing_count_transfers(),
    assignments: m.importing_count_assignments(),
    targets: m.importing_count_targets(),
  }) as const
export default function YnabDialog({ onClose }: { onClose: () => void }) {
  const regionNames = new Intl.DisplayNames(getLocale(), { type: 'region' })
  const hidden = useAmountsHidden()
  const router = useRouter(),
    save = useServerFn(importYnab)
  const [selection, setSelection] = useState<{
    file: File
    summary: ReturnType<typeof prepareYnabSnapshot>['summary']
  } | null>(null)
  const [open, setOpen] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [country, setCountry] = useState<CountryCode | ''>('')
  const summary = selection?.summary
  const labels = numbers()
  const [native, setNative] = useState<NativeExport | null>(null)
  const countries = summary
    ? countryCodes.filter((c) =>
        getCountryProfile(c).currencies.includes(summary.currency),
      )
    : []
  async function preview(file?: File) {
    setSelection(null)
    setNative(null)
    setError('')
    setCountry('')
    if (!file) return
    setBusy(true)
    try {
      if (file.size > maxSnapshotBytes) throw new UploadTooLargeError()
      if (file.name.toLowerCase().endsWith('.zip'))
        setNative(readYnabExport(new Uint8Array(await file.arrayBuffer())))
      else showPreview(await file.text(), file)
    } catch (e) {
      setError(e instanceof Error ? e.message : m.importing_read_failed())
    } finally {
      setBusy(false)
    }
  }
  function showPreview(content: string, file: File) {
    if (file.size > maxSnapshotBytes)
      throw new Error(m.importing_converted_too_large())
    const { summary: result } = prepareYnabSnapshot(content)
    const candidates = countryCodes.filter((c) =>
      getCountryProfile(c).currencies.includes(result.currency),
    )
    setCountry(candidates.length === 1 ? candidates[0] : '')
    setSelection({ file, summary: result })
    setError('')
  }
  async function commit() {
    if (!selection || !country || busy) return
    setBusy(true)
    setError('')
    try {
      const data = new FormData()
      data.set('snapshot', selection.file)
      data.set('country', country)
      const planId = await save({
        data,
        fetch: async (input, init) => {
          const response = await fetch(input, init)
          if (response.status === 413) throw new UploadTooLargeError()
          return response
        },
      })
      toast.success(m.importing_success())
      await router.navigate({
        to: '/plans/$planId',
        params: { planId },
        reloadDocument: true,
      })
    } catch (cause) {
      setError(
        cause instanceof UploadTooLargeError
          ? cause.message
          : m.importing_commit_failed(),
      )
      setBusy(false)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) setOpen(false)
      }}
    >
      <DialogContent
        className="flex max-h-[90dvh] flex-col sm:max-w-lg"
        // Unmount only after the exit animation finishes, so closing animates.
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && !open) onClose()
        }}
      >
        <DialogHeader>
          <DialogTitle>{m.importing_title()}</DialogTitle>
          <DialogDescription>{m.importing_description()}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-1">
          <details hidden={!!summary} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-medium">
              {m.importing_json_summary()}
            </summary>
            <p className="mt-2 text-muted-foreground">
              {m.importing_json_intro()}
            </p>
            <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-muted-foreground">
              <li>
                {m.importing_step_token_before()}{' '}
                <a
                  className="underline"
                  href="https://app.ynab.com/settings/developer"
                  target="_blank"
                  rel="noreferrer"
                >
                  {m.importing_step_token_link()}
                </a>
                {m.importing_step_token_after()}
              </li>
              <li>
                {m.importing_step_plans_before()}{' '}
                <a
                  className="underline"
                  href="https://api.ynab.com/v1#tag/plans/GET/plans"
                  target="_blank"
                  rel="noreferrer"
                >
                  {m.importing_step_plans_link()}
                </a>
                {m.importing_step_plans_after()}
              </li>
              <li>
                {m.importing_step_plan_before()}{' '}
                <a
                  className="underline"
                  href="https://api.ynab.com/v1#tag/plans/GET/plans/%7Bplan_id%7D"
                  target="_blank"
                  rel="noreferrer"
                >
                  {m.importing_step_plan_link()}
                </a>{' '}
                {m.importing_step_plan_after()}
              </li>
            </ol>
          </details>
          <details hidden={!!summary} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-medium">
              {m.importing_zip_summary()}
            </summary>
            <p className="mt-2 text-muted-foreground">
              {m.importing_zip_intro()}
            </p>
          </details>
          <Field>
            <FieldLabel htmlFor="ynab-file">
              {m.importing_file_label()}
            </FieldLabel>
            <Input
              type="file"
              id="ynab-file"
              accept=".json,.zip,application/json,application/zip"
              disabled={busy}
              onChange={(e) => void preview(e.target.files?.[0])}
            />
            <FieldDescription>
              {m.importing_file_description()}
            </FieldDescription>
          </Field>
          {native && (
            <div hidden={!!summary}>
              <ExportOptions
                source={native}
                onPreview={(content) =>
                  showPreview(
                    content,
                    new File([content], 'plan.json', {
                      type: 'application/json',
                    }),
                  )
                }
              />
            </div>
          )}
          {summary && (
            <>
              <section className="rounded-lg border p-3">
                <h3 className="font-medium">
                  {summary.name} · {summary.currency}
                </h3>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                  {(Object.keys(labels) as (keyof typeof labels)[]).map(
                    (key) => (
                      <div className="flex justify-between gap-1" key={key}>
                        <dt className="text-muted-foreground">{labels[key]}</dt>
                        <dd>{summary[key]}</dd>
                      </div>
                    ),
                  )}
                </dl>
              </section>
              <Field>
                <FieldLabel htmlFor="ynab-country">
                  {m.plans_country_label()}
                </FieldLabel>
                <Select
                  value={country}
                  onValueChange={(v) => setCountry(v as CountryCode)}
                  disabled={busy}
                >
                  <SelectTrigger id="ynab-country" className="w-full">
                    <SelectValue
                      placeholder={m.importing_country_placeholder()}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {countries.map((c) => (
                        <SelectItem key={c} value={c}>
                          {regionNames.of(c)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {m.importing_no_conversion({ currency: summary.currency })}
                </FieldDescription>
              </Field>
              <div>
                <h3 className="font-medium">{m.importing_what_changes()}</h3>
                <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
                  <li>{m.importing_not_imported()}</li>
                  {summary.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                  {native && <li>{m.importing_zip_only_note()}</li>}
                </ul>
                {native && (
                  <Button
                    variant="outline"
                    className="mt-2"
                    disabled={busy}
                    onClick={() => {
                      setSelection(null)
                      setError('')
                    }}
                  >
                    {m.importing_change_zip_settings()}
                  </Button>
                )}
              </div>
            </>
          )}
          {error && (
            <FieldError>
              {hidden ? m.importing_failed_hidden() : error}
            </FieldError>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            {m.common_cancel()}
          </Button>
          <Button
            disabled={!selection || !country || busy}
            onClick={() => void commit()}
          >
            {busy ? m.importing_working() : m.importing_submit()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
