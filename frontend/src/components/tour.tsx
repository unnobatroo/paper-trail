import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { XIcon } from "lucide-react"

import type { View } from "@/components/app-header"
import { Button } from "@/components/ui/button"

type Step = {
  /** The `data-tour` name of what the step is about. */
  target: string
  /** The view it lives in; the tour switches there first. */
  view?: View
  title: string
  body: string
}

/** Each step reads on its own, without the page around it (a screen reader may meet it alone). */
const STEPS: Step[] = [
  {
    target: "views",
    title: "Two views of the same record",
    body: "Overview shows what the public record says about the strategy. Review is where that record is built, one commitment at a time.",
  },
  {
    target: "funnel",
    view: "overview",
    title: "From promise to proof",
    body: "How far the checking has come: promises read from the strategy, confirmed as commitments, searched, and backed by evidence a person confirmed.",
  },
  {
    target: "split",
    view: "overview",
    title: "What the sources say",
    body: "Each tracked commitment by what its sources show: done, progress, nothing found, or still open. Pick a line to list those commitments.",
  },
  {
    target: "stages",
    view: "review",
    title: "Four steps for each commitment",
    body: "To confirm: check the promise against its page. To search: look for evidence on the official sites. To review: judge what was found. Done: nothing left to do.",
  },
  {
    target: "list",
    view: "review",
    title: "The commitments, in the strategy's order",
    body: "Pick one to see it beside the list: the page it was read from with the sentence marked, and the evidence found for it.",
  },
  {
    target: "help",
    title: "Help stays here",
    body: "This tour, what Paper Trail does, the glossary and the keyboard shortcuts are under Help.",
  },
]

const ANCHOR = "--tour-target"

/**
 * A walkthrough of the page: one step at a time, tethered to what it explains, that leaves the
 * page usable around it (a non-modal popover). It starts only when asked, so focus moves into it;
 * closing it hands focus back to what the last step pointed at. Mounted for one run: each run
 * starts at the first step.
 */
export function Tour({ view, onView, onClose }: { view: View; onView: (v: View) => void; onClose: () => void }) {
  const [at, setAt] = useState(0)
  // which way the reader is going, so a step with nothing to point at is passed over that way
  const [dir, setDir] = useState<1 | -1>(1)
  const go = (to: number) => {
    setDir(to < at ? -1 : 1)
    setAt(to)
  }
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const step = STEPS[at]

  // go to the step's view, then find what it points at; a step whose target isn't on the page
  // (no commitment confirmed yet, say) is passed over
  useEffect(() => {
    if (step.view && step.view !== view) {
      onView(step.view)
      return
    }
    let tries = 0
    let frame = 0
    const look = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
      if (el) return setTarget(el)
      if (++tries > 30) {
        const next = at + dir
        if (next >= 0 && next < STEPS.length) setAt(next)
        else onClose()
        return
      }
      frame = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [at, dir, step, view, onView, onClose])

  // tether the step to its target and mark the target
  useLayoutEffect(() => {
    if (!target) return
    target.style.setProperty("anchor-name", ANCHOR)
    target.setAttribute("data-tour-active", "")
    target.scrollIntoView?.({ block: "nearest", behavior: "smooth" })
    // without the popover api the card still shows: its css pins it to a corner of the screen
    const popover = ref.current
    if (popover && "showPopover" in popover && !popover.matches(":popover-open")) popover.showPopover()
    nextRef.current?.focus()
    return () => {
      target.style.removeProperty("anchor-name")
      target.removeAttribute("data-tour-active")
    }
  }, [target])

  const finish = () => {
    if (ref.current && "hidePopover" in ref.current && ref.current.matches(":popover-open")) ref.current.hidePopover()
    const back = target?.matches("a,button,input,[tabindex]") ? target : target?.querySelector<HTMLElement>("a,button,input,[tabindex]")
    setTarget(null)
    onClose()
    back?.focus()
  }

  const last = at === STEPS.length - 1
  return (
    <div
      ref={ref}
      popover="manual"
      role="dialog"
      aria-labelledby={titleId}
      className="tour-step layer-overlay w-[min(22rem,calc(100dvw-2rem))] rounded-xl p-4 text-popover-foreground shadow-lg ring-1 ring-foreground/10"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          finish()
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="type-body font-semibold">
          {step.title}
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="End the tour" onClick={finish}>
          <XIcon />
        </Button>
      </div>
      <p className="type-secondary mt-1 text-pretty">{step.body}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="type-label type-num" aria-live="polite">
          {at + 1} of {STEPS.length}
        </span>
        <div className="flex gap-2">
          {at > 0 && (
            <Button size="sm" variant="ghost" onClick={() => go(at - 1)}>
              Back
            </Button>
          )}
          <Button ref={nextRef} size="sm" onClick={() => (last ? finish() : go(at + 1))}>
            {last ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </div>
  )
}
