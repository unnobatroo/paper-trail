import type { Ref } from "react"
import { SearchIcon } from "lucide-react"

import { Input } from "@/components/ui/input"

type Props = { label: string; value: string; onChange: (value: string) => void; inputRef: Ref<HTMLInputElement> }

/** The search in the header: it narrows the list on the page as you type. */
export function SearchBox({ label, value, onChange, inputRef }: Props) {
  return (
    <search className="relative mx-auto w-full max-w-140 min-w-0 flex-1 max-sm:order-3 max-sm:max-w-none max-sm:min-w-36">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input ref={inputRef} type="search" aria-label={label} placeholder="Search" className="pl-9.5" value={value} onChange={(e) => onChange(e.target.value)} />
    </search>
  )
}
