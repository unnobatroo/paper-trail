import { NoteCard } from "@/components/note-card"
import { helpButton } from "@/components/shell/review-tools"
import { Popover } from "@/components/ui/popover"

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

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
export function Shortcuts({ open, onOpenChange }: Props) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <NoteCard crowded anchor={helpButton("shortcuts")} title="Keyboard shortcuts" text="Not while you type or a dialog is open.">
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
      </NoteCard>
    </Popover>
  )
}
