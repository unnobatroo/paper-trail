/** Keeps `--keyboard` at how much of the window's lower end the phone's keyboard covers, for what is fixed there. CSS can't tell: the window keeps its size. */
export function followKeyboard() {
  const seen = window.visualViewport
  if (!seen) return
  const measure = () => {
    // zoomed in, less is seen as well, without a keyboard
    const covered = seen.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - seen.height - seen.offsetTop)
    document.documentElement.style.setProperty("--keyboard", `${Math.round(covered)}px`)
  }
  seen.addEventListener("resize", measure)
  seen.addEventListener("scroll", measure)
}
