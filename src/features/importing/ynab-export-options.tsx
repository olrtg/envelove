import { useState } from 'react'
import { useAmountsHidden } from '#/hooks/use-amount-privacy'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel, FieldError } from '#/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { accountTypeLabel } from '#/features/accounts/account-types'
import { accountTypes } from '#/features/accounts/account.schemas'
import type { AccountType } from '#/features/accounts/account.schemas'
import { currencyCodes } from '#/lib/country-profiles'
import type { CurrencyCode } from '#/lib/country-profiles'
import { exportSnapshot } from './ynab-export'
import type { NativeExport, DateOrder } from './ynab-export'
import { m } from '#/paraglide/messages'

function Choice<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: T | ''
  options: readonly T[]
  onChange: (v: T) => void
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={m.importing_choose()} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {accountTypes.includes(option as AccountType)
                  ? accountTypeLabel(option as AccountType)
                  : option}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

export function ExportOptions({
  source,
  onPreview,
}: {
  source: NativeExport
  onPreview: (content: string) => void
}) {
  const hidden = useAmountsHidden()
  const [currency, setCurrency] = useState<CurrencyCode | ''>(''),
    [order, setOrder] = useState<DateOrder | ''>(''),
    [types, setTypes] = useState(() => new Map<string, AccountType>()),
    [error, setError] = useState('')
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-3">
      <div>
        <h3 className="font-medium">{m.importing_match_title()}</h3>
        <p className="text-muted-foreground">
          {m.importing_match_description({ name: source.name })}
        </p>
      </div>
      <Choice
        id="export-currency"
        label={m.importing_plan_currency()}
        value={currency}
        options={currencyCodes}
        onChange={setCurrency}
      />
      {source.register.length > 0 && (
        <Choice
          id="export-dates"
          label={m.importing_date_order({ date: source.register[0].Date })}
          value={order}
          options={['DMY', 'MDY', 'YMD'] as const}
          onChange={setOrder}
        />
      )}
      {source.accounts.map((name, index) => (
        <Choice
          key={name}
          id={`export-account-${index}`}
          label={name}
          value={types.get(name) ?? ''}
          options={
            source.cards.has(name)
              ? ['credit_card', 'line_of_credit']
              : accountTypes
          }
          onChange={(v) => setTypes(new Map(types).set(name, v))}
        />
      ))}
      {error && (
        <FieldError>
          {hidden ? m.importing_preview_failed_hidden() : error}
        </FieldError>
      )}
      <Button
        variant="secondary"
        disabled={
          !currency ||
          (source.register.length > 0 && !order) ||
          types.size !== source.accounts.length
        }
        onClick={() => {
          if (!currency) return
          try {
            onPreview(exportSnapshot(source, currency, order || 'YMD', types))
            setError('')
          } catch (e) {
            setError(
              e instanceof Error ? e.message : m.importing_read_export_failed(),
            )
          }
        }}
      >
        {m.importing_preview_zip()}
      </Button>
    </section>
  )
}
