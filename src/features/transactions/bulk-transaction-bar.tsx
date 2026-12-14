import { useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { useFormatForAria, useHotkeys } from '@tanstack/react-hotkeys'
import { ChevronDown, X } from 'lucide-react'
import { useIsMobile } from '#/hooks/use-mobile'
import { appHotkeys } from '#/features/shortcuts/app-hotkeys'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Button } from '#/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { Input } from '#/components/ui/input'
import { Field, FieldLabel } from '#/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { m } from '#/paraglide/messages'
import { bulkTransactions } from './transactions.functions'
import { confirmationKey } from './reconciliation'
import type { BulkTransactionInput } from './transaction.schemas'
import { builtInGroupName } from '#/features/categories/category-names'

type Action = BulkTransactionInput['action']
export function BulkTransactionBar({
  planId,
  accountId,
  rows,
  today,
  groups,
  onSelectAll,
  allSelected,
  onClose,
  onSaved,
}: {
  planId: string
  accountId?: string
  rows: Array<Parameters<typeof confirmationKey>[0]>
  today: string
  groups: Array<{
    id: string
    name: string
    kind: string
    categories: Array<{ id: string; name: string; hidden: boolean }>
  }>
  allSelected: boolean
  onSelectAll: () => void
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const save = useServerFn(bulkTransactions)
  const mobile = useIsMobile()
  const [dialog, setDialog] = useState<'category' | 'memo' | 'delete' | null>(
    null,
  )
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const count = rows.length
  const transfer = rows.some((r) => r.transferId)
  const locked = rows.some((r) => r.reconciled)
  const future = rows.some((r) => r.date > today)
  const formatForAria = useFormatForAria()
  const ready = !busy && !dialog
  useHotkeys([
    {
      hotkey: appHotkeys['register.clear-selection'],
      callback: onClose,
      options: { enabled: ready },
    },
    {
      hotkey: appHotkeys['register.delete'],
      callback: () => open('delete'),
      options: { enabled: ready },
    },
    {
      hotkey: appHotkeys['register.delete-alt'],
      callback: () => open('delete'),
      options: { enabled: ready },
    },
  ])
  function open(next: typeof dialog) {
    setError('')
    setValue('')
    setDialog(next)
  }
  async function apply(action: Action) {
    setError('')
    setBusy(true)
    try {
      await save({
        data: {
          planId,
          accountId,
          rows: rows.map((r) => ({
            id: r.id,
            confirmation: confirmationKey(r),
          })),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          action,
        },
      })
      await onSaved()
      onClose()
    } catch (e) {
      setError(
        e instanceof Error ? e.message : m.transactions_bulk_update_failed(),
      )
    } finally {
      setBusy(false)
    }
  }
  const actions = [
    ...(!allSelected
      ? [
          {
            label: m.transactions_bulk_select_all_loaded(),
            run: onSelectAll,
            variant: 'ghost' as const,
          },
        ]
      : []),
    {
      label: m.transactions_bulk_categorize(),
      disabled: transfer,
      run: () => open('category'),
    },
    {
      label: m.transactions_bulk_mark_cleared(),
      disabled: locked || future || rows.every((r) => r.cleared),
      run: () => void apply({ kind: 'cleared', cleared: true }),
    },
    {
      label: m.transactions_bulk_mark_uncleared(),
      disabled: locked || rows.every((r) => !r.cleared),
      run: () => void apply({ kind: 'cleared', cleared: false }),
    },
    { label: m.transactions_bulk_edit_memo(), run: () => open('memo') },
    {
      label: m.common_delete(),
      run: () => open('delete'),
      variant: 'destructive' as const,
      keyShortcuts:
        [
          formatForAria(appHotkeys['register.delete'].hotkey),
          formatForAria(appHotkeys['register.delete-alt'].hotkey),
        ]
          .filter(Boolean)
          .join(' ') || undefined,
    },
  ]
  return (
    <>
      <div aria-hidden="true" className="h-16" />
      <section
        aria-label={m.transactions_bulk_actions_label()}
        aria-busy={busy}
        className="fixed inset-x-2 bottom-3 z-20 animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:slide-in-from-bottom-0 mx-auto flex w-fit max-w-[calc(100%-1rem)] flex-wrap items-center justify-center gap-1 rounded-xl border bg-background p-2 shadow-lg md:left-(--sidebar-width)"
      >
        <span role="status" className="px-2 text-sm font-medium">
          {m.transactions_bulk_selected({ count })}
        </span>
        {mobile ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" disabled={busy}>
                {m.transactions_actions()}
                <ChevronDown data-icon="inline-end" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-44">
              <DropdownMenuGroup>
                {actions.map((a) => (
                  <DropdownMenuItem
                    key={a.label}
                    disabled={a.disabled}
                    onSelect={a.run}
                    variant={
                      a.variant === 'destructive' ? 'destructive' : 'default'
                    }
                  >
                    {a.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          actions.map((a) => (
            <Button
              key={a.label}
              size="sm"
              variant={a.variant ?? 'outline'}
              disabled={busy || a.disabled}
              aria-keyshortcuts={
                'keyShortcuts' in a ? a.keyShortcuts : undefined
              }
              onClick={a.run}
            >
              {a.label}
            </Button>
          ))
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={m.transactions_bulk_clear_selection()}
          aria-keyshortcuts={formatForAria(
            appHotkeys['register.clear-selection'].hotkey,
          )}
          disabled={busy}
          onClick={onClose}
        >
          <X />
        </Button>
        {error && !dialog && (
          <p role="alert" className="w-full text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
      <AlertDialog
        open={dialog !== null}
        onOpenChange={(v) => {
          if (!v && !busy) setDialog(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog === 'delete'
                ? m.transactions_bulk_delete_title({ count })
                : dialog === 'memo'
                  ? m.transactions_bulk_memo_title({ count })
                  : m.transactions_bulk_category_title({ count })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === 'delete'
                ? `${m.transactions_bulk_delete_description()}${transfer ? ` ${m.transactions_bulk_delete_transfer_note()}` : ''}${rows.some((r) => r.reconciled || r.counterpartReconciled) ? ` ${m.transactions_bulk_delete_reconciled_note()}` : ''}`
                : dialog === 'memo'
                  ? `${m.transactions_bulk_memo_description()}${transfer ? ` ${m.transactions_bulk_memo_transfer_note()}` : ''}`
                  : m.transactions_bulk_category_description()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialog === 'memo' && (
            <Field>
              <FieldLabel htmlFor="bulk-memo">
                {m.transactions_memo()}
              </FieldLabel>
              <Input
                id="bulk-memo"
                maxLength={200}
                disabled={busy}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </Field>
          )}
          {dialog === 'category' && (
            <Field>
              <FieldLabel htmlFor="bulk-category">
                {m.transactions_category()}
              </FieldLabel>
              <Select value={value} onValueChange={setValue} disabled={busy}>
                <SelectTrigger id="bulk-category" className="w-full">
                  <SelectValue
                    placeholder={m.transactions_bulk_choose_category()}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="__uncategorized__">
                      {m.transactions_uncategorized()}
                    </SelectItem>
                  </SelectGroup>
                  {groups
                    .filter((g) => g.kind !== 'credit_card_payments')
                    .map((g) => (
                      <SelectGroup key={g.id}>
                        <SelectLabel>{builtInGroupName(g)}</SelectLabel>
                        {g.categories
                          .filter((c) => !c.hidden)
                          .map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {g.kind === 'inflow'
                                ? m.categories_ready_to_assign()
                                : c.name}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {m.common_cancel()}
            </AlertDialogCancel>
            <Button
              disabled={busy || (dialog === 'category' && !value)}
              variant={dialog === 'delete' ? 'destructive' : 'default'}
              onClick={() => {
                if (dialog)
                  void apply(
                    dialog === 'delete'
                      ? { kind: 'delete' }
                      : dialog === 'memo'
                        ? { kind: 'memo', memo: value }
                        : {
                            kind: 'category',
                            categoryId:
                              value === '__uncategorized__' ? null : value,
                          },
                  )
              }}
            >
              {dialog === 'delete'
                ? m.transactions_bulk_delete_confirm({ count })
                : m.transactions_bulk_update_confirm({ count })}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
