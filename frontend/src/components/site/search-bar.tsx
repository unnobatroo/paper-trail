import type { ReactNode, Ref } from "react"
import { motion } from "motion/react"
import { SearchIcon } from "lucide-react"

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  inputRef?: Ref<HTMLInputElement>
  /** The button at its end. */
  children?: ReactNode
}

/** The one search of the public pages. It is the same bar on the front page and over the list, and glides between them. */
export function SearchBar({ value, onChange, onSubmit, inputRef, children }: Props) {
  return (
    <motion.form
      role="search"
      layoutId="search"
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className="flex h-16.5 w-full items-center gap-3 rounded-full bg-card pr-2.25 pl-5.5 shadow-[0_0_0_1.5px_var(--edge),0_12px_30px_-10px_#0000003d] transition-shadow focus-within:shadow-[0_0_0_2.5px_var(--focus-edge),0_0_0_8px_color-mix(in_srgb,var(--mark)_var(--focus-glow),transparent),0_12px_30px_-10px_#0000003d] narrow:h-14.5 narrow:pl-4.5"
    >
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
