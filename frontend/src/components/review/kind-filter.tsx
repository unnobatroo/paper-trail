import { ListFilterIcon } from "lucide-react"

import { SimpleSelect } from "@/components/simple-select"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  kind: string
  onKind: (kind: string) => void
}

/** Narrows the list to one kind (counts stay whole). It is an icon, and says the kind's name while there is one. */
export function KindFilter({ counts, kind, onKind }: Props) {
  const total = Object.values(counts).reduce((n, c) => n + c, 0)
  const narrowed = kind === "all" ? undefined : KIND_SECTION[kind]
  if (!total && !narrowed) return null

  return (
    <SimpleSelect
      label={narrowed ? `Filter by type: ${narrowed}` : "Filter by type"}
      value={kind}
      onChange={onKind}
      icon={narrowed ? undefined : <ListFilterIcon className="size-4.5" aria-hidden="true" />}
      short={narrowed}
      className={narrowed ? "bg-foreground/12 font-[600] text-foreground hover:bg-foreground/16 dark:bg-foreground/12" : "border-transparent bg-transparent text-muted-foreground hover:bg-soft hover:text-foreground dark:bg-transparent"}
      options={[
        { value: "all", label: `All types (${total})` },
        ...KIND_ORDER.filter((k) => counts[k]).map((k) => ({ value: k, label: `${KIND_SECTION[k]} (${counts[k]})` })),
      ]}
    />
  )
}
