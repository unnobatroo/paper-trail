import { useRef, type ReactNode, type Ref } from "react"
import { SearchIcon, XIcon } from "lucide-react"

import { Key } from "@/components/review/action-card"
import { Glass } from "@/components/glass"
import { Button } from "@/components/ui/button"

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  inputRef: Ref<HTMLInputElement>
  /** What else narrows the list, at its end. */
  children?: ReactNode
}

/** The search over a list of the review: it narrows the list below as you type. The small sister of the public pages' search. */
export function ListSearch({ label, value, onChange, inputRef, children }: Props) {
  const field = useRef<HTMLElement>(null)
  return (
    <search ref={field} className="relative isolate flex h-11 shrink-0 items-center gap-2 search-field pr-1.5 pl-4">
      <Glass radius={22} />
      <SearchIcon className="size-4.5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Safari and Firefox leave it as it is
        onKeyDown={(e) => { if (e.key === "Escape") onChange("") }}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 text-base pointer-coarse:text-[1rem] tracking-[-0.015em] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear the search"
          className="rounded-full"
          onClick={() => {
            onChange("")
            field.current!.querySelector("input")!.focus()
          }}
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : <span className="text-foreground/75 last:mr-1.5"><Key>/</Key></span>}
      {children}
    </search>
  )
}
