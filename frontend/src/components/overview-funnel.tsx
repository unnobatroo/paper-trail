import { RouteIcon } from "lucide-react"

import { Explained } from "@/components/info-tip"
import { Card, CardTitle } from "@/components/ui/card"
import { percent, type Overview as Summary } from "@/lib/overview"

/** From what the strategy promises to what the record shows, each step a share of the promises read. */
export function Funnel({ summary }: { summary: Summary }) {
  const steps = [
    { label: "Read from the strategy", hint: "Possible promises found in the strategy's text", value: summary.read },
    { label: "Confirmed as commitments", hint: "A person checked each against the page it came from", value: summary.confirmed },
    { label: "Searched in full", hint: "The official sources were searched for every part of it", value: summary.searched },
    { label: "With evidence of progress", hint: "A person confirmed a source showing it planned, funded, under way or done", value: summary.evidenced },
  ]
  return (
    <Card data-tour="funnel">
      <CardTitle icon={RouteIcon}>From promise to proof</CardTitle>
      {/* one grid for all steps, so every bar has the same length to be compared on */}
      <ul className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 gap-y-3 @md:grid-cols-[12rem_minmax(0,1fr)_max-content]">
        {steps.map((s) => (
          <li key={s.label} className="col-span-full grid grid-cols-subgrid items-center gap-y-1">
            <span className="type-body">{s.label}</span>
            <Explained
              about={s.label}
              info={`${s.value.toLocaleString()} of ${summary.read.toLocaleString()}. ${s.hint}.`}
              aria-label={`About: ${s.label}`}
              className="group col-span-2 row-start-2 flex h-6 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @md:col-span-1 @md:row-start-1 @md:col-start-2"
            >
              <span className="keep-color h-2 w-full overflow-hidden rounded-full bg-brand/15 ring-foreground/25 transition-shadow group-hover:ring-2 group-aria-expanded:ring-2">
                <span
                  className="keep-color block h-full rounded-full bg-brand"
                  style={{ width: summary.read ? `${(s.value / summary.read) * 100}%` : "0%" }}
                />
              </span>
            </Explained>
            <span className="type-body type-num text-right">
              {s.value.toLocaleString()} <span className="text-muted-foreground">· {percent(s.value, summary.read)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
