/** As long as a fold takes, and a little more. */
const WHILE = 340

let latest = 0

/** What holds an element and scrolls: a pane, or the page. */
function scrollerOf(el: Element): Element | null {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement)
    if (/auto|scroll/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at
  return document.scrollingElement
}

/**
 * Keeps the line that was pressed under the pointer while something above it folds, then scrolls just
 * far enough to show all of what it opened. The next press, or scrolling by hand, takes over.
 */
export function holdInPlace(pressed: Element) {
  const scroller = scrollerOf(pressed)
  if (!scroller) return
  const mine = ++latest
  const opens = pressed.getAttribute("aria-expanded") !== "true"
  const top = pressed.getBoundingClientRect().top
  const end = performance.now() + WHILE
  const letGo = () => { if (mine === latest) latest++ }
  scroller.addEventListener("wheel", letGo, { once: true, passive: true })
  scroller.addEventListener("touchmove", letGo, { once: true, passive: true })
  const step = () => {
    if (mine !== latest || !pressed.isConnected) return
    const moved = pressed.getBoundingClientRect().top - top
    if (Math.abs(moved) >= 1) scroller.scrollTop += moved
    if (performance.now() < end) requestAnimationFrame(step)
    else if (opens) pressed.closest("[data-slot=accordion-item]")?.scrollIntoView?.({ block: "nearest", behavior: document.documentElement.hasAttribute("data-still") ? "auto" : "smooth" })
  }
  requestAnimationFrame(step)
}
