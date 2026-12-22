import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { XIcon } from "lucide-react"
import { toast } from "sonner"

import type { View } from "@/lib/address"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle } from "@/components/ui/popover"

type Step = {
  /** The `data-tour` name of what the step is about. */
  target: string
  /** The view it lives in; the tour switches there first. */
  view?: Exclude<View, "commitment">
  title: string
  body: string
}

/** Each step reads on its own, without the page around it (a screen reader may meet it alone). */
const STEPS: Step[] = [
  {
    target: "views",
    title: "Two pages, one record",
    body: "Promises shows what the public record says about the strategy. Review is where that record is built, one commitment at a time.",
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
    target: "dates",
    view: "overview",
    title: "Deadlines and what changed",
    body: "Which promises are past their year, and which gained confirmed evidence since a day you pick. In the list, a commitment's title opens its own page, with a link to share.",
  },
  {
    target: "stages",
    view: "review",
    title: "Four steps for each commitment",
    body: "Confirm: check the promise against its page. Search: look for evidence on the official sites. Judge: decide what was found. Done: nothing left to do.",
  },
  {
    target: "list",
    view: "review",
    title: "The promises, in the strategy's order",
    body: "Pick one to see it beside the list: the page it was read from with the sentence marked, and the evidence found for it.",
  },
  {
    target: "help",
    title: "Help stays here",
    body: "This tour, what Paper Trail does, the glossary and the keyboard shortcuts are under Help.",
  },
]

const WAIT_TOAST = "tour-waiting"

/** Focusable things inside a target, for handing focus back when the tour ends. */
const FOCUSABLE = "a[href],button:not([disabled]),input,select,textarea,[tabindex]"

/**
 * A walkthrough of the page: one step at a time, tethered to what it explains, that leaves the
 * page usable around it (a non-modal popover that a click elsewhere doesn't close). It starts only
 * when asked, so focus moves into it; closing it hands focus back to what the last step pointed
 * at. Mounted for one run: each run starts at the first step.
 */
export function Tour({ view, onView, onClose }: { view: View; onView: (v: Exclude<View, "commitment">) => void; onClose: () => void }) {
  const [at, setAt] = useState(0)
  // which way the reader is going, so a step with nothing to point at is passed over that way
  const [dir, setDir] = useState<1 | -1>(1)
  const go = (to: number) => {
    setDir(to < at ? -1 : 1)
    setAt(to)
  }
  // what a step points at, bound to that step: while the next one is found, no card shows
  const [found, setFound] = useState<{ at: number; el: HTMLElement } | null>(null)
  // the page is still loading what this step points at: the tour waits, and says so
  const [waiting, setWaiting] = useState(false)
  const target = found?.at === at ? found.el : null
  const nextRef = useRef<HTMLButtonElement>(null)
  const step = STEPS[at]

  // go to the step's view, then find what it points at. while the page is still loading
  // (`data-tour-pending`) the tour waits on this step, however long that takes; a step whose
  // target isn't there once it has loaded (no commitment confirmed yet, say) is passed over
  useEffect(() => {
    if (step.view && step.view !== view) {
      onView(step.view)
      return
    }
    let settled = 0
    let frame = 0
    const look = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
      if (el) {
        setWaiting(false)
        return setFound({ at, el })
      }
      const loading = !!document.querySelector("[data-tour-pending]")
      setWaiting(loading)
      if (!loading) settled++
      if (settled > 30) {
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

  // mark the target, bring it into view
  useLayoutEffect(() => {
    if (!target) return
    target.setAttribute("data-tour-active", "")
    target.scrollIntoView?.({ block: "nearest" })
    return () => target.removeAttribute("data-tour-active")
  }, [target])

  // while it waits, a message with a way out, so a stalled page can't trap the reader
  const finishRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (!waiting) return
    toast.loading("The tour waits for the page to load…", {
      id: WAIT_TOAST,
      action: { label: "End the tour", onClick: () => finishRef.current() },
    })
    return () => {
      toast.dismiss(WAIT_TOAST)
    }
  }, [waiting])

  const finish = () => {
    // back to what the last step pointed at: its first control, or the target itself
    let back = target?.matches(FOCUSABLE) ? target : target?.querySelector<HTMLElement>(FOCUSABLE)
    if (!back && target) {
      target.setAttribute("tabindex", "-1")
      back = target
    }
    setFound(null)
    onClose()
    back?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    finishRef.current = finish
  })
  const last = at === STEPS.length - 1
  // where neither side of the target has room (a list that fills a phone, a phone on its side)
  // the card lies over the target, whole, instead of running off the window
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const cramped =
    !!target &&
    target.offsetHeight > window.innerHeight - 32 * rem && // the card is up to 16rem high
    target.offsetWidth > window.innerWidth - 24 * rem // and 22rem wide
  return (
    <Popover
      open={!!target}
      modal={false}
      onOpenChange={(open, details) => {
        // a click on the page leaves the tour open: it stays until the reader ends it
        if (!open && details.reason !== "outside-press" && details.reason !== "focus-out") finish()
      }}
    >
      <PopoverContent
        key={at}
        anchor={target}
        side="bottom"
        align="start"
        collisionPadding={8}
        collisionAvoidance={{ side: cramped ? "shift" : "flip" }}
        sideOffset={12}
        initialFocus={nextRef}
        finalFocus={false}
        className="max-h-[calc(100dvh-1rem)] w-[min(22rem,calc(100dvw-2rem))] gap-3 overflow-y-auto p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <PopoverHeader>
            <PopoverTitle render={<h2 />} className="font-semibold">
              {step.title}
            </PopoverTitle>
          </PopoverHeader>
          <Button variant="ghost" size="icon-sm" aria-label="End the tour" onClick={finish}>
            <XIcon />
          </Button>
        </div>
        <PopoverDescription className="text-muted-foreground text-pretty">{step.body}</PopoverDescription>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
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
      </PopoverContent>
    </Popover>
  )
}
