import { useId, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'

import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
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
import { Spinner } from '#/components/ui/spinner'
import { m } from '#/paraglide/messages'

import {
  getPlanSharing,
  sharePlanWith,
  unsharePlanWith,
} from './plans.functions'

export function SharePlanDialog({
  open,
  onOpenChange,
  ownerEmail,
  plan,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ownerEmail: string
  plan: { id: string; name: string }
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const getPlanSharingFn = useServerFn(getPlanSharing)
  const sharePlanFn = useServerFn(sharePlanWith)
  const unsharePlanFn = useServerFn(unsharePlanWith)
  const queryKey = ['plan-sharing', plan.id]
  const sharing = useQuery({
    queryKey,
    queryFn: () => getPlanSharingFn({ data: { id: plan.id } }),
    enabled: open,
    staleTime: 0,
  })
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function change(run: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await run()
      setEmail('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : m.plans_share_failed())
    } finally {
      await queryClient.invalidateQueries({ queryKey })
      setBusy(false)
    }
  }

  const candidates = sharing.data?.candidates ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{m.plans_share_title({ name: plan.name })}</DialogTitle>
          <DialogDescription>{m.plans_share_description()}</DialogDescription>
        </DialogHeader>

        {sharing.isPending ? (
          <Spinner className="mx-auto" />
        ) : sharing.isError ? (
          <FieldError>{m.plans_share_failed()}</FieldError>
        ) : (
          <>
            <ul className="divide-y rounded-lg border text-sm">
              <li className="flex items-center gap-3 px-3 py-2">
                <span className="truncate">{ownerEmail}</span>
                <span className="ml-auto text-muted-foreground">
                  {m.plans_share_owner()}
                </span>
              </li>
              {sharing.data.members.map((member) => (
                <li
                  className="flex items-center gap-3 px-3 py-1.5"
                  key={member.userId}
                >
                  <span className="truncate">{member.email}</span>
                  <Button
                    aria-label={m.plans_share_remove_label({
                      email: member.email,
                    })}
                    className="ml-auto"
                    disabled={busy}
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      change(() =>
                        unsharePlanFn({
                          data: { id: plan.id, userId: member.userId },
                        }),
                      )
                    }
                  >
                    {m.plans_share_remove()}
                  </Button>
                </li>
              ))}
              {sharing.data.members.length === 0 && (
                <li className="px-3 py-2 text-muted-foreground">
                  {m.plans_share_nobody()}
                </li>
              )}
            </ul>

            <Field>
              <FieldLabel htmlFor={id}>{m.plans_share_with()}</FieldLabel>
              {candidates.length > 0 ? (
                <div className="flex gap-2">
                  <Select value={email} onValueChange={setEmail}>
                    <SelectTrigger className="min-w-0 flex-1" id={id}>
                      <SelectValue placeholder={m.plans_share_choose()} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {candidates.map((candidate) => (
                          <SelectItem key={candidate} value={candidate}>
                            {candidate}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Button
                    disabled={!email || busy}
                    onClick={() =>
                      change(() =>
                        sharePlanFn({ data: { id: plan.id, email } }),
                      )
                    }
                  >
                    {m.plans_share_add()}
                  </Button>
                </div>
              ) : (
                <FieldDescription id={id}>
                  {m.plans_share_none_left()}
                </FieldDescription>
              )}
              {error && <FieldError>{error}</FieldError>}
            </Field>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
