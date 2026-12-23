import { useShortcut } from "@/hooks/use-shortcut"

type Shortcuts = {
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

/** The review's keyboard shortcuts. What is open on the desk takes its own keys: c, r and 1 to 5. */
export function useReviewShortcuts({ ids, openId, onOpen, onHelp, onSearchBox, onSelect, onFindEvidence }: Shortcuts) {
  const at = openId !== null ? ids.indexOf(openId) : -1
  useShortcut("j", () => onOpen(ids[Math.min(at + 1, ids.length - 1)]), ids.length > 0)
  useShortcut("k", () => onOpen(ids[Math.max(at - 1, 0)]), ids.length > 0)
  useShortcut("?", onHelp)
  useShortcut("/", onSearchBox)
  useShortcut("x", () => onSelect?.(), !!onSelect)
  useShortcut("s", () => onFindEvidence?.(), !!onFindEvidence)
}
