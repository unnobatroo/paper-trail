import { CompassIcon, FileSearchIcon, ScrollTextIcon, UserCheckIcon } from "lucide-react"

import { NoteCard } from "@/components/note-card"
import { helpButton } from "@/components/shell/review-tools"
import { Button } from "@/components/ui/button"
import { Popover } from "@/components/ui/popover"
import { markIntroSeen } from "@/lib/intro"

const STEPS = [
  {
    icon: ScrollTextIcon,
    title: "The promises, word for word",
    body: "Each with its page and sentence.",
  },
  {
    icon: FileSearchIcon,
    title: "The public record",
    body: "Decisions, tenders and news from official sites.",
  },
  {
    icon: UserCheckIcon,
    title: "A person decides",
    body: "Nothing counts as evidence until someone has read it.",
  },
]

/** What Paper Trail does, in three sentences; opens on a first visit and at its button. */
export function Intro({ open, onOpenChange, onTour }: { open: boolean; onOpenChange: (open: boolean, by?: { reason: string; event: Event }) => void; onTour: () => void }) {
  const close = (next: boolean, by?: { reason: string; event: Event }) => {
    if (!next) markIntroSeen()
    onOpenChange(next, by)
  }
  return (
    <Popover open={open} onOpenChange={close}>
      <NoteCard bare align="start" anchor={helpButton("intro")} headline title="Is the strategy being delivered?" text="Paper Trail checks a climate strategy against the public record.">
        <ol className="flex flex-col gap-4">
          {STEPS.map((s) => (
            <li key={s.title} className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3">
              <span className="bg-soft flex size-9 items-center justify-center rounded-full">
                <s.icon className="size-4 text-primary" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="font-medium">{s.title}</span>
                <span className="text-muted-foreground text-pretty">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => close(false)}>
            Skip
          </Button>
          <Button
            variant="ink"
            onClick={() => {
              close(false)
              onTour()
            }}
          >
            <CompassIcon data-icon="inline-start" />
            Show me around
          </Button>
        </div>
      </NoteCard>
    </Popover>
  )
}
