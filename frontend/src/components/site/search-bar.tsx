import type { ReactNode, Ref } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { motion } from "motion/react"
import { SearchIcon } from "lucide-react"

import { Glass } from "@/components/glass"
import { GLIDE } from "@/lib/motion"

/** A filter in it: as tall as its buttons. */
export const BIG = "data-[size=default]:h-12 max-w-64 px-4.5 text-base narrow:data-[size=default]:h-11 narrow:max-w-36 narrow:px-3.5 narrow:text-sm"

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  inputRef?: Ref<HTMLInputElement>
  /** What stands at its end: a filter, a button. */
  children?: ReactNode
}

/** The one search of the public pages. It is the same bar on the front page and over the list, and glides between them. */
export function SearchBar({ value, onChange, onSubmit, inputRef, children }: Props) {
  const narrow = useMediaQuery("(width <= 56.25rem)")
  return (
    <motion.form
      role="search"
      layoutId="search"
      transition={GLIDE}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className="relative isolate flex h-16.5 w-full items-center gap-3 search-field pr-2.25 pl-5.5 [--field-drop:0_12px_30px_-10px_#0000003d] narrow:h-14.5 narrow:pl-4.5"
    >
      {/* on a phone it lies over whole lines of words, like a menu */}
      <Glass radius={33} frosted={narrow} />
      <SearchIcon className="size-5.25 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Trees, solar panels, cycling…"
        aria-label="Look up a promise"
        autoComplete="off"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 text-xl tracking-[-0.025em] outline-none placeholder:text-muted-foreground narrow:text-[1.0625rem]"
      />
      {children}
    </motion.form>
  )
}
