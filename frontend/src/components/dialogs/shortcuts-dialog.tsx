import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

const SHORTCUTS: [string, string][] = [
  ["j  k", "Next and previous row, match or message"],
  ["c", "Confirm the open promise, or the open match with the chosen relationship"],
  ["r", "Reject the open promise or match"],
  ["1–5", "Choose how the open match relates (Judge)"],
  ["x", "Select or unselect it for a bulk action"],
  ["s", "Find evidence for it (Search)"],
  ["/", "Go to the search box"],
  ["?", "Show this list"],
]

/** The keyboard shortcuts, because a shortcut nobody can find saves nobody any time. */
export function ShortcutsDialog({ open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent clipAt={74}>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>They work when no dialog is open and you are not typing.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt className="flex gap-1">
                {keys.split("  ").map((k) => (
                  <kbd key={k} className="rounded-md bg-soft px-2 py-0.5 font-sans font-semibold">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
