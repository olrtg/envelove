import { Fragment } from 'react'
import {
  HotkeysProvider,
  useAppHotkeyList,
  useFormatForDisplay,
  useHotkey,
} from '@tanstack/react-hotkeys'
import type { Hotkey, HotkeySequence } from '@tanstack/react-hotkeys'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Kbd, KbdGroup } from '#/components/ui/kbd'
import { m } from '#/paraglide/messages'
import {
  appHotkeys,
  shortcutGroups,
  useSingleKeyShortcuts,
} from './app-hotkeys'

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-5 sm:max-w-lg">
        {/* While open, only the dialog's own shortcuts work. */}
        <HotkeysProvider scope="shortcuts-dialog" exclusive>
          <ShortcutsList onClose={() => onOpenChange(false)} />
        </HotkeysProvider>
      </DialogContent>
    </Dialog>
  )
}

function ShortcutsList({ onClose }: { onClose: () => void }) {
  useHotkey(appHotkeys['shortcuts.open'], onClose)
  const items = useAppHotkeyList()
  const singleKey = useSingleKeyShortcuts()
  return (
    <>
      <DialogHeader>
        <DialogTitle>{m.shortcuts_title()}</DialogTitle>
        <DialogDescription>{m.shortcuts_description()}</DialogDescription>
      </DialogHeader>
      {!singleKey && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          {m.shortcuts_single_key_off()}
        </p>
      )}
      <div className="-mx-4 flex flex-col gap-5 overflow-y-auto px-4">
        {shortcutGroups.map((group) => {
          // Alternative keys for one action share a row.
          const rows = new Map<string, Array<Hotkey | HotkeySequence>>()
          for (const { appHotkey } of items) {
            const label = appHotkey.meta?.label?.()
            if (appHotkey.meta?.group !== group.id || !label) continue
            if (!appHotkey.hotkey) continue
            rows.set(label, [...(rows.get(label) ?? []), appHotkey.hotkey])
          }
          return (
            <section
              key={group.id}
              aria-labelledby={`shortcuts-${group.id}`}
              className="flex flex-col gap-1.5"
            >
              <h3
                id={`shortcuts-${group.id}`}
                className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
              >
                {group.label()}
              </h3>
              <table className="w-full text-sm">
                <thead className="sr-only">
                  <tr>
                    <th scope="col">{m.shortcuts_action()}</th>
                    <th scope="col">{m.shortcuts_keys()}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows].map(([label, hotkeys]) => (
                    <tr key={label} className="border-b last:border-0">
                      <th
                        scope="row"
                        className="py-1.5 pr-4 text-left font-normal"
                      >
                        {label}
                      </th>
                      <td className="py-1.5 text-right whitespace-nowrap">
                        <Keys hotkeys={hotkeys} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )
        })}
      </div>
    </>
  )
}

function Keys({ hotkeys }: { hotkeys: Array<Hotkey | HotkeySequence> }) {
  const formatForDisplay = useFormatForDisplay()
  return hotkeys.map((hotkey, index) => (
    <Fragment key={index}>
      {index > 0 && (
        <span className="px-1.5 text-muted-foreground">{m.shortcuts_or()}</span>
      )}
      <KbdGroup>
        {(Array.isArray(hotkey) ? hotkey : [hotkey]).map((step, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <span className="text-xs text-muted-foreground">
                {m.shortcuts_then()}
              </span>
            )}
            <Kbd>{formatForDisplay(step)}</Kbd>
          </Fragment>
        ))}
      </KbdGroup>
    </Fragment>
  ))
}
