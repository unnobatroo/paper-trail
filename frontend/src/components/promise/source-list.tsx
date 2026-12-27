import { useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { PencilIcon } from "lucide-react"

import { SourceText } from "@/components/bilingual"
import { Caution, EvidenceWarnings, OwnReport, ProjectCodes } from "@/components/evidence-bits"
import { Quote } from "@/components/quote"
import { CorrectSource } from "@/components/review/correct-source"
import { SavedCopy } from "@/components/promise/saved-copy"
import { SourceLink } from "@/components/source-link"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { ANSWERS } from "@/lib/answers"
import { FLAG_LABEL, isSentence, longDay, saysMore } from "@/lib/labels"
import { nameOf, titleOf, type Recorded } from "@/lib/trail"
import { cn } from "@/lib/utils"

/** The flag a promise's own line says once for all its sources. */
const CHANGED = "regression_warning"

type Props = {
  sources: Recorded[]
  /** The promise says already that a contract behind it was changed: only a source that differs from the others says it again. */
  contractSaid?: boolean
  /** On the public pages a source shows only a passage that reads as a sentence; on the desk, all there is. */
  desk?: boolean
  /** A person may correct them here. */
  correctable?: boolean
  /** All are folded at first. */
  folded?: boolean
}

/** The sources on record, wherever they are shown: a small card each, one open at a time, at first the one that shows the most. */
export function SourceList({ sources, contractSaid = false, desk = false, correctable = false, folded = false }: Props) {
  const first = sources.find((s) => s.relationship === "direct_implementation") ?? sources[0]
  const [open, setOpen] = useState<number[]>(folded ? [] : [first.linkId])
  const said = contractSaid && sources.every((s) => s.ev.flags.includes(CHANGED))
  return (
    <Accordion className="gap-2.5" value={open} onValueChange={setOpen}>
      {sources.map((source) => <SourceCard key={source.linkId} source={source} open={open.includes(source.linkId)} said={said} desk={desk} correctable={correctable} />)}
    </Accordion>
  )
}

type CardProps = { source: Recorded; open: boolean; said: boolean; desk: boolean; correctable: boolean }

/** What it is to the promise, what it is called, and where and when it was published; its own words once it is open. */
function SourceCard({ source: { ev, relationship, confirmedAt, linkId, savedCopy }, open, said, desk, correctable }: CardProps) {
  const { label, icon: Icon, color } = ANSWERS[relationship ?? "supporting"]
  const { number, name } = nameOf(ev)
  const quote = desk ? ev.snippet || ev.status_excerpt : ev.status_excerpt && isSentence(ev.status_excerpt) ? ev.status_excerpt : null
  // said above the list, or under the source's title
  const changed = !said && ev.flags.includes(CHANGED)
  const [correcting, setCorrecting] = useState(false)
  const correct = useRef<HTMLButtonElement>(null)
  const title = useUnfolding(open)
  return (
    <AccordionItem value={linkId} render={<article />} className="relative scroll-my-3 rounded-2xl bg-background px-4 py-3.5 not-last:border-b-0 has-[[data-slot=accordion-trigger]:hover]:shadow-[0_0_0_1.5px_var(--foreground)] has-[[data-slot=accordion-trigger]:active]:scale-[0.99] transition-[box-shadow,scale] duration-200 print:border">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 pr-7 text-sm text-muted-foreground">
        <span style={{ "--note": color } as CSSProperties} className="flex h-7 items-center gap-1.5 rounded-full bg-[color-mix(in_oklab,var(--note)_80%,var(--card))] px-2.5 font-semibold text-foreground dark:note-tint">
          <Icon className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />{label}
        </span>
        {ev.published_on ? <time dateTime={ev.published_on}>{longDay(ev.published_on)}</time> : desk && confirmedAt && <span>Confirmed {longDay(confirmedAt)}</span>}
      </div>
      {/* pressed anywhere on what shows of it, it opens; its arrow stands in the corner */}
      <AccordionTrigger className={cn("static border-0 p-0 text-lg leading-normal font-semibold tracking-[-0.018em] hover:no-underline after:absolute after:inset-x-0 after:top-0 after:rounded-2xl focus-visible:ring-0 focus-visible:after:outline-3 focus-visible:after:outline-ring **:data-[slot=accordion-trigger-icon]:absolute **:data-[slot=accordion-trigger-icon]:top-5 **:data-[slot=accordion-trigger-icon]:right-4", open ? "after:h-14" : "after:bottom-0")}>
        <span ref={title} title={open ? undefined : titleOf(ev)} className={cn("block overflow-clip", !open && "line-clamp-2")}>
          {number && <span className="mr-2 tabular-nums">{number}</span>}
          <SourceText className={number ? "font-medium" : undefined}>{open ? titleOf(ev).slice(number.length).trim() : name}</SourceText>
        </span>
      </AccordionTrigger>
      {changed && <Caution className="mt-2.5 text-sm text-muted-foreground">{FLAG_LABEL[CHANGED]}</Caution>}
      <AccordionContent className="grid justify-items-start gap-2.5 pt-2.5 pb-0 text-base [&_a]:no-underline [&_a]:hover:underline">
        <EvidenceWarnings ev={ev} without={CHANGED} />
        {ev.progress_report && <OwnReport />}
        {quote && saysMore(quote, ev.title) && <Quote className="text-lg leading-[1.55]">{quote}</Quote>}
        <ProjectCodes ev={ev} />
        <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <SourceLink url={ev.url} title={ev.title} />
          {savedCopy?.has_quote && <SavedCopy copy={savedCopy} />}
          {correctable && relationship && (
            <>
              <Button ref={correct} size="sm" variant="ghost" className="-mr-2 ml-auto focus-visible:-outline-offset-3" aria-label={`Correct: ${titleOf(ev)}`} aria-haspopup="dialog" aria-expanded={correcting} onClick={() => setCorrecting(true)}><PencilIcon aria-hidden="true" />Correct</Button>
              <CorrectSource key={relationship} linkId={linkId} relationship={relationship} open={correcting} onOpenChange={setCorrecting} button={correct} />
            </>
          )}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}

/** A title that shows two lines while it is folded grows to all of them, at the pace of what opens under it. */
function useUnfolding(open: boolean) {
  const el = useRef<HTMLSpanElement>(null)
  const height = useRef<number>(undefined)
  useLayoutEffect(() => {
    const now = el.current?.offsetHeight
    if (height.current && now && now !== height.current && !document.documentElement.hasAttribute("data-still"))
      el.current?.animate?.({ height: [`${height.current}px`, `${now}px`] }, { duration: 280, easing: "cubic-bezier(0.22, 0.7, 0.2, 1)" })
    height.current = now
  }, [open])
  return el
}
