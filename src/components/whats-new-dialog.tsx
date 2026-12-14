import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import type { ReleaseNotes } from '#/lib/release'
import { appVersion, releaseUrl } from '#/lib/release'
import { markWhatsNewSeen } from '#/lib/release.functions'
import { m } from '#/paraglide/messages'

// Shown once after the server is upgraded, with the notes for every release
// since the user last saw this dialog.
export function WhatsNewDialog({ notes }: { notes: ReleaseNotes[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  function close() {
    setOpen(false)
    void markWhatsNewSeen().then(() => router.invalidate())
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[85svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {m.shell_whats_new_title({ version: appVersion })}
          </DialogTitle>
          <DialogDescription>
            {m.shell_whats_new_description()}
          </DialogDescription>
        </DialogHeader>
        {notes.map((release) => (
          <section key={release.version} className="flex flex-col gap-2">
            {notes.length > 1 && (
              <h3 className="text-sm font-medium">{release.version}</h3>
            )}
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
              {release.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <DialogFooter className="sm:justify-between">
          <Button variant="link" className="px-0" asChild>
            <a href={releaseUrl(appVersion)} target="_blank" rel="noreferrer">
              {m.shell_whats_new_release_notes()}
            </a>
          </Button>
          <Button onClick={close}>{m.common_done()}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
