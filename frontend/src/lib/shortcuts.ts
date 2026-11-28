const TYPING = /^(INPUT|TEXTAREA|SELECT)$/

/**
 * Whether a key press is meant as a shortcut: not while typing, not with a modifier, not while a
 * dialog is open, and not inside a select's popup (it uses letters for typeahead).
 */
export function isShortcut(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || TYPING.test(el.tagName) || el.isContentEditable) return false
  if (el.closest("[role=listbox],[role=option],[role=combobox]")) return false
  return !document.querySelector("[role=dialog]")
}
