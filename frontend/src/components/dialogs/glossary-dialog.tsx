import { useMeta } from "@/api/hooks"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

/** The terms and codes used in the source documents, in plain words. */
export function GlossaryDialog({ open, onOpenChange }: DialogProps) {
  const meta = useMeta()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle>Glossary</DialogTitle>
          <DialogDescription>Words and codes you will meet in the strategy.</DialogDescription>
        </DialogHeader>
        {/* focusable, so it can be scrolled from the keyboard in every browser */}
        <section aria-label="Terms" tabIndex={0} className="scroll-fade max-h-[60dvh] overflow-y-auto rounded-md pr-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [--scroll-fade-size:1.25rem]">
          <dl className="grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-4 gap-y-2">
            {meta.data?.glossary.map((g) => (
              <div key={g.term} className="contents">
                <dt className="font-medium">{g.term}</dt>
                <dd>{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
