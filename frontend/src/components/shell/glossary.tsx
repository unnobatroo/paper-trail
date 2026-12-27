import { useMeta } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { helpButton } from "@/components/shell/help-menu"
import { Popover } from "@/components/ui/popover"

type Props = { open: boolean; onOpenChange: (open: boolean) => void }

/** The terms and codes used in the source documents, in plain words. */
export function Glossary({ open, onOpenChange }: Props) {
  const meta = useMeta()
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <NoteCard anchor={helpButton} title="Glossary" text="Words and codes from the strategy.">
        {/* focusable, so it can be scrolled from the keyboard in every browser */}
        <section aria-label="Terms" tabIndex={0} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <dl className="grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-4 gap-y-2">
            {meta.data?.glossary.map((g) => (
              <div key={g.term} className="contents">
                <dt className="font-medium">{g.term}</dt>
                <dd>{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      </NoteCard>
    </Popover>
  )
}
