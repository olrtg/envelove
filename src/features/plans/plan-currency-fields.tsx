import { useRef } from 'react'
import { useAmountsHidden } from '#/hooks/use-amount-privacy'
import { SearchableSelect } from '#/components/searchable-select'
import { Field, FieldDescription, FieldLabel } from '#/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  countryCodes,
  currencyCodes,
  formatCurrencyForCountry,
  getCountryProfile,
} from '#/lib/country-profiles'
import type { CountryCode, CurrencyCode } from '#/lib/country-profiles'
import { m } from '#/paraglide/messages'
import { getLocale } from '#/paraglide/runtime'

// Country names and their order follow the app language.
const optionsByLocale = new Map<
  string,
  ReturnType<typeof buildCountryOptions>
>()
function countryOptions() {
  const locale = getLocale()
  let options = optionsByLocale.get(locale)
  if (!options) {
    options = buildCountryOptions(locale)
    optionsByLocale.set(locale, options)
  }
  return options
}
function buildCountryOptions(locale: string) {
  const names = new Intl.DisplayNames(locale, { type: 'region' })
  const collator = new Intl.Collator(locale)
  const items = countryCodes.map((value) => ({
    value,
    label: names.of(value) ?? value,
  }))
  items.sort((a, b) => collator.compare(a.label, b.label))
  return [{ id: 'countries', items }]
}

type Selection = { country: CountryCode; currency: CurrencyCode | '' }

export function PlanCurrencyFields({
  country,
  currency,
  onChange,
}: Selection & { onChange: (value: Selection) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const hidden = useAmountsHidden()
  const { currencies } = getCountryProfile(country)
  const choices = currencies.length ? currencies : currencyCodes
  return (
    <>
      <Field ref={container}>
        <FieldLabel htmlFor="plan-country">
          {m.plans_country_label()}
        </FieldLabel>
        <SearchableSelect
          id="plan-country"
          pageSize={24}
          container={container}
          groups={countryOptions()}
          value={country}
          emptyMessage={m.plans_country_empty()}
          placeholder={m.plans_country_placeholder()}
          onChange={(value) => {
            const next = value as CountryCode
            if (next !== country)
              onChange({
                country: next,
                currency: getCountryProfile(next).currencies.at(0) ?? '',
              })
          }}
        />
      </Field>
      {choices.length > 1 || (currency && currency !== choices[0]) ? (
        <Field>
          <FieldLabel htmlFor="plan-currency">
            {m.plans_currency_label()}
          </FieldLabel>
          <Select
            value={currency}
            onValueChange={(value) =>
              onChange({ country, currency: value as CurrencyCode })
            }
          >
            <SelectTrigger id="plan-currency" className="w-full">
              <SelectValue placeholder={m.plans_currency_placeholder()} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {(currency && !choices.includes(currency)
                  ? [currency, ...choices]
                  : choices
                ).map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {!currencies.length && (
            <FieldDescription>
              {m.plans_no_official_currency()}
            </FieldDescription>
          )}
        </Field>
      ) : null}
      {currency && !hidden && (
        <div className="rounded-lg border bg-muted/50 p-3">
          <p className="text-xs text-muted-foreground">
            {m.plans_local_preview({ currency })}
          </p>
          <p className="mt-1 font-medium">
            {formatCurrencyForCountry(123456.789, country, currency)}
          </p>
        </div>
      )}
    </>
  )
}
