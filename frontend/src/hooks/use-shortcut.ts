import { createContext, useContext } from "react"
import { useIsPresent } from "motion/react"
import { useHotkeys } from "react-hotkeys-hook"

/** Not with a modifier, not while a key is held down, not under a dialog or an open popover, and not in a list that takes letters itself. */
function meantForSomethingElse(e: KeyboardEvent): boolean {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.shiftKey && e.key.length > 1)) return true
  if (e.target instanceof Element && e.target.closest("[role=listbox],[role=combobox],[contenteditable]")) return true
  return !!document.querySelector("[role=dialog],[data-slot=popover-content]")
}

/** What came a moment ago, before it can have been seen, takes no keys yet. */
export const KeysWait = createContext(false)

/**
 * What a key does on this page, off while someone types. Keys are named by what they type, so they
 * hold on every keyboard layout; several are separated by a comma. What is on its way out takes no
 * more keys: they are meant for what comes in.
 */
export function useShortcut(keys: string, act: (key: string) => void, enabled = true) {
  const present = useIsPresent()
  const wait = useContext(KeysWait)
  useHotkeys(keys, (e) => act(e.key.toLowerCase()), {
    enabled: enabled && present && !wait,
    useKey: true,
    // a "?" or a "/" needs Shift on one keyboard and not on another
    ignoreModifiers: true,
    ignoreEventWhen: meantForSomethingElse,
    enableOnFormTags: ["radio"],
    preventDefault: true,
  })
}
