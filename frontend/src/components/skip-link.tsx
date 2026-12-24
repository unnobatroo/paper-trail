import type { ComponentProps } from "react"

/** The first link of a page, seen once it has focus: past everything on top, to what the page is about. */
export function SkipLink(props: ComponentProps<"a">) {
  return (
    <a {...props} className="fixed -top-15 left-4 z-50 rounded-xl bg-foreground px-4 py-2.5 text-background focus:top-2.5 pointer-coarse:py-3 print:hidden">
      Skip to content
    </a>
  )
}
