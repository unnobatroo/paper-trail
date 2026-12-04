const SEEN = "paper-trail:intro-seen"

/** Whether this browser has seen the introduction; it opens by itself only the first time. */
export const introSeen = () => {
  try {
    return localStorage.getItem(SEEN) === "1"
  } catch {
    return true // storage off: never pester
  }
}

export const markIntroSeen = () => {
  try {
    localStorage.setItem(SEEN, "1")
  } catch {
    // storage off: nothing to remember it in
  }
}
