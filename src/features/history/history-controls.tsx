import { useEffect, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useFormatForAria, useHotkeys } from '@tanstack/react-hotkeys'
import { Redo2, Undo2 } from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { Button } from '#/components/ui/button'
import { useAmountsHidden } from '#/hooks/use-amount-privacy'
import { formatCurrencyForCountry } from '#/lib/country-profiles'
import { appHotkeys } from '#/features/shortcuts/app-hotkeys'
import { m } from '#/paraglide/messages'
import type { HistoryReceipt, HistorySummary } from './history.schemas'
import { reverseSavedAction } from './history.functions'
import {
  changed,
  clearHistory,
  exclusive,
  historyBusy,
  historyEpoch,
  historySnapshot,
  historySubscribe,
  historyRequestIds,
  pendingRetry,
  requestWithRetry,
  refreshHistoryViews,
  stackFor,
} from './history-state'

function actionLabel(action: string) {
  switch (action) {
    case 'setCategoryAssigned':
      return m.history_set_category_assigned()
    case 'changeTarget':
      return m.history_change_target()
    case 'fundTarget':
      return m.history_fund_target()
    case 'moveMoney':
      return m.history_move_money()
    case 'createAccount':
      return m.history_create_account()
    case 'updateAccount':
      return m.history_update_account()
    case 'pairLoan':
      return m.history_pair_loan()
    case 'createCategoryGroup':
      return m.history_create_category_group()
    case 'updateCategoryGroupName':
      return m.history_update_category_group_name()
    case 'createCategory':
      return m.history_create_category()
    case 'updateCategoryName':
      return m.history_update_category_name()
    case 'updateCategoryHidden':
      return m.history_update_category_hidden()
    case 'reorderCategoryGroups':
      return m.history_reorder_category_groups()
    case 'moveCategory':
      return m.history_move_category()
    case 'deleteCategory':
      return m.history_delete_category()
    case 'deleteCategoryGroup':
      return m.history_delete_category_group()
    case 'createPayee':
      return m.history_create_payee()
    case 'renamePayee':
      return m.history_rename_payee()
    case 'deletePayee':
      return m.history_delete_payee()
    case 'updatePlanSettings':
      return m.history_update_plan_settings()
    case 'reconcileAccount':
      return m.history_reconcile_account()
    case 'updateLoanBalance':
      return m.history_update_loan_balance()
    case 'createTransaction':
      return m.history_create_transaction()
    case 'updateTransaction':
      return m.history_update_transaction()
    case 'deleteTransaction':
      return m.history_delete_transaction()
    default:
      return action
  }
}

function describeSummary(summary: HistorySummary) {
  if (summary.kind === 'combinePayees')
    return m.history_combine_payees({
      count: summary.count,
      name: summary.name,
    })
  if (summary.kind === 'bulkTransactions')
    return summary.deleted
      ? m.history_bulk_delete_transactions({ count: summary.count })
      : m.history_bulk_update_transactions({ count: summary.count })
  const label = actionLabel(summary.action)
  let description = summary.names.length
    ? m.history_description_names({ label, names: summary.names.join(', ') })
    : label
  const { money, assignments = [] } = summary
  if (!money) return description
  const format = (amount: number) =>
    formatCurrencyForCountry(
      amount / 1000,
      money.countryCode,
      money.currencyCode,
    )
  for (const assignment of assignments) {
    description = m.history_description_assignment({
      description,
      before: format(assignment.before),
      after: format(assignment.after),
      month: assignment.month,
    })
  }
  return description
}

// Receipts store what happened, so each viewer reads it in their language.
function describe(receipt: HistoryReceipt) {
  return receipt.summary
    ? describeSummary(receipt.summary)
    : (receipt.description ?? '')
}

function describeTop(stack: HistoryReceipt[] | undefined) {
  const receipt = stack?.at(-1)
  return receipt && describe(receipt)
}

function HistoryMessage({
  direction,
  receipt,
}: {
  direction: 'undo' | 'redo'
  receipt: HistoryReceipt
}) {
  const hidden = useAmountsHidden()
  if (hidden)
    return direction === 'undo'
      ? m.history_undid_hidden()
      : m.history_redid_hidden()
  const description = describe(receipt)
  return direction === 'undo'
    ? m.history_undid({ description })
    : m.history_redid({ description })
}

export function HistoryControls({ planId }: { planId?: string }) {
  const hidden = useAmountsHidden()
  useSyncExternalStore(historySubscribe, historySnapshot, () => 0)
  const queryClient = useQueryClient()
  const router = useRouter()
  const stack = planId ? stackFor(planId) : undefined
  async function refresh() {
    await queryClient.invalidateQueries()
    router.clearCache()
    await router.invalidate()
    refreshHistoryViews()
  }
  async function reverse(direction: 'undo' | 'redo') {
    if (!planId || historyBusy() || pendingRetry()) return
    const started = historyEpoch()
    const source = stackFor(planId)[direction]
    const entry = source.at(-1)
    if (!entry) return
    const run = async (ids: ReturnType<typeof historyRequestIds>) => {
      const data = {
        ...ids,
        receiptId: entry.id,
        generation: entry.generation,
        direction,
      }
      const receipt = await reverseSavedAction({ data })
      if (started !== historyEpoch()) return
      source.pop()
      stackFor(planId)[direction === 'undo' ? 'redo' : 'undo'].push(receipt)
      changed()
      try {
        if (entry.payees)
          await router.navigate({
            to: '/plans/$planId/payees',
            params: { planId },
          })
        else if (entry.accountId)
          await router.navigate({
            to: '/plans/$planId/accounts/$accountId',
            params: { planId, accountId: entry.accountId },
          })
        else if (entry.accountId === null)
          await router.navigate({
            to: '/plans/$planId/accounts',
            params: { planId },
          })
        else
          await router.navigate({
            to: '/plans/$planId',
            params: { planId },
            search: entry.month ? { month: entry.month } : {},
          })
        await refresh()
      } catch {
        toast.error(m.history_view_refresh_failed())
      }
      toast.success(<HistoryMessage direction={direction} receipt={entry} />)
    }
    try {
      const ids = historyRequestIds()
      await exclusive(() => requestWithRetry(() => run(ids)))
    } catch (error) {
      const message =
        error instanceof Error ? error.message : m.common_request_failed()
      toast.error(
        direction === 'undo'
          ? m.history_undo_failed({ error: message })
          : m.history_redo_failed({ error: message }),
      )
    }
  }
  const formatForAria = useFormatForAria()
  useHotkeys(
    [
      {
        hotkey: appHotkeys['history.undo'],
        callback: () => void reverse('undo'),
      },
      {
        hotkey: appHotkeys['history.redo'],
        callback: () => void reverse('redo'),
      },
      {
        hotkey: appHotkeys['history.redo-alt'],
        callback: () => void reverse('redo'),
      },
    ],
    { enabled: Boolean(planId) },
  )
  useEffect(() => () => clearHistory(), [])
  const blocked = historyBusy() || Boolean(pendingRetry())
  return (
    <>
      {planId && (
        <div
          className="flex gap-1 md:absolute md:right-4 md:top-4"
          role="group"
          aria-label={m.history_group_label()}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={blocked || !stack?.undo.length}
            onClick={() => void reverse('undo')}
            title={hidden ? undefined : describeTop(stack?.undo)}
            aria-keyshortcuts={formatForAria(appHotkeys['history.undo'].hotkey)}
          >
            <Undo2 data-icon="inline-start" />
            {m.common_undo()}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={blocked || !stack?.redo.length}
            onClick={() => void reverse('redo')}
            title={hidden ? undefined : describeTop(stack?.redo)}
            aria-keyshortcuts={
              [
                formatForAria(appHotkeys['history.redo'].hotkey),
                formatForAria(appHotkeys['history.redo-alt'].hotkey),
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
          >
            <Redo2 data-icon="inline-start" />
            {m.common_redo()}
          </Button>
          {pendingRetry() && (
            <Button
              disabled={historyBusy()}
              onClick={() =>
                void exclusive(async () => {
                  try {
                    const retry = pendingRetry()
                    if (retry) await requestWithRetry(retry)
                    await refresh()
                  } catch (error) {
                    toast.error(
                      error instanceof Error ? error.message : String(error),
                    )
                  }
                })
              }
            >
              {m.history_retry_save()}
            </Button>
          )}
        </div>
      )}
      <Toaster richColors />
    </>
  )
}
