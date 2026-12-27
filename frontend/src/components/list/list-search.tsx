import { useRef, type ReactNode, type Ref } from "react"
import { XIcon } from "lucide-react"

import { Glass } from "@/components/glass"
import { Button } from "@/components/ui/button"

type Props = {
  label: string
  /** The words in the empty field, when they say more than its name. */
  hint?: string
  value: string
  onChange: (value: string) => void
  inputRef: Ref<HTMLInputElement>
  /** What else narrows the list, at its end. */
  children?: ReactNode
}

/** The search over a list of the review: it narrows the list below as you type. The small sister of the public pages' search. */
export function ListSearch({ label, hint = label, value, onChange, inputRef, children }: Props) {
  const field = useRef<HTMLElement>(null)
  return (
    <search ref={field} className="relative isolate flex h-11 min-w-0 flex-1 items-center gap-2 search-field pr-1.5 pl-4">
      <Glass radius={22} />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Safari and Firefox leave it as it is
        onKeyDown={(e) => { if (e.key === "Escape") onChange("") }}
        placeholder={hint}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 text-base pointer-coarse:text-[1rem] tracking-[-0.015em] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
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
      )}
      {children}
    </search>
  )
}
