import { SimpleSelect } from "@/components/simple-select"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  kind: string
  onKind: (kind: string) => void
}

/** Narrows the list to one kind (counts stay whole). It says which, at the end of the list's search. */
export function KindFilter({ counts, kind, onKind }: Props) {
  const total = Object.values(counts).reduce((n, c) => n + c, 0)
  const narrowed = kind === "all" ? undefined : KIND_SECTION[kind]
  const name = narrowed ?? "All types"
  if (!total && !narrowed) return null

  return (
    <SimpleSelect
      label={`Filter by type: ${name}`}
      value={kind}
      onChange={onKind}
      short={name}
      className={cn("bg-soft hover:bg-soft-strong dark:bg-soft", narrowed && "bg-foreground/12 font-[600] text-foreground hover:bg-foreground/16 dark:bg-foreground/12")}
      options={[
        { value: "all", label: `All types (${total})` },
        ...KIND_ORDER.filter((k) => counts[k]).map((k) => ({ value: k, label: `${KIND_SECTION[k]} (${counts[k]})` })),
      ]}
    />
  )
}
