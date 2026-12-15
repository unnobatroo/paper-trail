import { CompassIcon, FileSearchIcon, ScrollTextIcon, UserCheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { markIntroSeen } from "@/lib/intro"

const STEPS = [
  {
    icon: ScrollTextIcon,
    title: "The promises, word for word",
    body: "Every commitment in the strategy, with the page and the sentence it comes from.",
  },
  {
    icon: FileSearchIcon,
    title: "The public record",
    body: "Council decisions, tenders, project pages and news from the official sites, matched to each commitment.",
  },
  {
    icon: UserCheckIcon,
    title: "A person decides",
    body: "Nothing counts as evidence until a reviewer has read it. Where the record is silent, that is reported too.",
  },
]

/** What Paper Trail does, in three sentences; opens on a first visit and from Help. */
export function Intro({ open, onOpenChange, onTour }: { open: boolean; onOpenChange: (open: boolean) => void; onTour: () => void }) {
  const close = (next: boolean) => {
    if (!next) markIntroSeen()
    onOpenChange(next)
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl text-balance">Is the strategy being delivered?</DialogTitle>
          <DialogDescription className="text-pretty">
            Paper Trail checks a climate strategy against what the municipality and its partners publish.
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-4 py-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="enter grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3" style={{ "--i": i + 1 } as React.CSSProperties}>
              <span className="layer-raised flex size-9 items-center justify-center rounded-full">
                <s.icon className="size-4 text-brand-ink" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="type-body font-medium">{s.title}</span>
                <span className="type-secondary text-pretty">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <Button variant="ghost" onClick={() => close(false)}>
            Skip
          </Button>
          <Button
            onClick={() => {
              close(false)
              onTour()
            }}
          >
            <CompassIcon data-icon="inline-start" />
            Show me around
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
