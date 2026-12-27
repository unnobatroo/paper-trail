/** As long as a fold takes, and a little more. */
const WHILE = 340

let latest = 0

/** What holds an element and scrolls: a pane, or the page. */
function scrollerOf(el: Element): Element | null {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement)
    if (/auto|scroll/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at
  return document.scrollingElement
}

/** Shows a header that stays at the top, where another one may lie on it: at the place it has in the list. */
export function uncover(header: Element) {
  const stays = header.closest<HTMLElement>("h2")
  if (!stays) return
  stays.style.position = "static"
  stays.scrollIntoView?.({ block: "nearest" })
  stays.style.position = ""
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
  const panel = pressed.parentElement?.nextElementSibling
  const top = pressed.getBoundingClientRect().top
  const end = performance.now() + WHILE
  const letGo = () => { if (mine === latest) latest++ }
  scroller.addEventListener("wheel", letGo, { once: true, passive: true })
  scroller.addEventListener("touchmove", letGo, { once: true, passive: true })
  const step = () => {
    if (mine !== latest || !pressed.isConnected) return
    const moved = pressed.getBoundingClientRect().top - top
    if (Math.abs(moved) >= 1) scroller.scrollTop += moved
    // what folds under a header that stays takes the page along, or the next header would lie down on it
    const under = panel?.isConnected ? pressed.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom : 0
    if (!opens && under >= 1) scroller.scrollTop -= under
    if (performance.now() < end) requestAnimationFrame(step)
    else if (!opens) uncover(pressed)
    else (pressed.closest("h2") ? pressed.parentElement?.nextElementSibling : pressed.closest("[data-slot=accordion-item]"))?.scrollIntoView?.({ block: "nearest", behavior: document.documentElement.hasAttribute("data-still") ? "auto" : "smooth" })
  }
  requestAnimationFrame(step)
}
