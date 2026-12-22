import { useEffect } from "react"

import { isShortcut } from "@/lib/shortcuts"

type Shortcuts = {
  /** outside the review only ? does something */
  inReview: boolean
  /** what j and k walk, in the order of the list, and which of them is open */
  ids: number[]
  openId: number | null
  onOpen: (id: number) => void
  onHelp: () => void
  onSearchBox: () => void
  /** left out when there is nothing to select or to search for */
  onSelect?: () => void
  onFindEvidence?: () => void
}

/**
 * The page's keyboard shortcuts, off while typing or while a dialog is open. What is open in the
 * detail takes its own keys: c, r and 1 to 5.
 */
export function useReviewShortcuts({ inReview, ids, openId, onOpen, onHelp, onSearchBox, onSelect, onFindEvidence }: Shortcuts) {
  // no dependency list: the keys always act on what is on screen now
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return
      if (e.key === "?") onHelp()
      if (!inReview) return
      if ((e.key === "j" || e.key === "k") && ids.length) {
        const i = openId !== null ? ids.indexOf(openId) : -1
        onOpen(ids[e.key === "j" ? Math.min(i + 1, ids.length - 1) : Math.max(i - 1, 0)])
      } else if (e.key === "/") {
        e.preventDefault()
        onSearchBox()
      } else if (e.key === "x") onSelect?.()
      else if (e.key === "s") onFindEvidence?.()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })
}
