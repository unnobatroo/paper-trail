import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { XIcon } from "lucide-react"
import { toast } from "sonner"

import { PaperClip } from "@/components/site/paper-clip"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type Step = {
  /** The `data-tour` name of what the step is about. */
  target: string
  title: string
  body: string
  /** The edge its clip is on: the one with nothing to press beside it. */
  clip: "left" | "right"
}

/** Each step reads on its own, without the page around it (a screen reader may meet it alone). */
const STEPS: Step[] = [
  {
    target: "views",
    title: "One record for everyone",
    body: "What you decide here shows in All promises.",
    clip: "right",
  },
  {
    target: "stages",
    title: "Four steps for each promise",
    body: "Confirm the promise, search for sources, judge them, done.",
    clip: "right",
  },
  {
    target: "list",
    title: "The promises, by topic",
    body: "Pick one to see its page and its sources.",
    clip: "right",
  },
  {
    target: "help",
    title: "Help stays here",
    body: "The tour, glossary and keyboard shortcuts.",
    clip: "left",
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
export function Tour({ onClose }: { onClose: () => void }) {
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

  // find what the step points at. while the page is still loading
  // (`data-tour-pending`) the tour waits on this step, however long that takes; a step whose
  // target isn't there once it has loaded (no commitment confirmed yet, say) is passed over
  useEffect(() => {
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
  }, [at, dir, step, onClose])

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
    setFound(null)
    onClose()
    if (!target) return
    // back to what the last step pointed at: the target, or the first control in it that shows
    // (a hidden one doesn't take focus)
    for (const el of [target, ...target.querySelectorAll<HTMLElement>(FOCUSABLE)]) {
      el.focus({ preventScroll: true })
      if (document.activeElement === el) return
    }
    target.tabIndex = -1
    target.focus({ preventScroll: true })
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
        sideOffset={8}
        initialFocus={nextRef}
        finalFocus={false}
        className="w-88 max-w-[calc(100dvw-2rem)] p-0"
      >
        {/* on a phone there is no room beside the note */}
        <PaperClip side={step.clip} className="[--mm:0.15rem] narrow:hidden" />
        <div className={cn("grid max-h-[calc(100dvh-1rem)] gap-3 overflow-y-auto scrollbar-none p-4 narrow:px-4", step.clip === "right" ? "pr-10" : "pl-10")}>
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
          <PopoverDescription>{step.body}</PopoverDescription>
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
              <Button ref={nextRef} variant="ink" size="sm" onClick={() => (last ? finish() : go(at + 1))}>
                {last ? "Done" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
