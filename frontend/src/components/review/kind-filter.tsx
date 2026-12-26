import { Children, type ReactNode } from "react"
import { ListFilterIcon } from "lucide-react"

import { SimpleSelect } from "@/components/simple-select"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  kind: string
  onKind: (kind: string) => void
  /** Only an icon, filled in while the list is narrowed. */
  small?: boolean
  /** What to do with the selection, shown on the same line when there is one. */
  children?: ReactNode
}

/** The list's own toolbar: narrow it to one kind (counts stay whole), or act on the selection. */
export function KindFilter({ counts, kind, onKind, small, children }: Props) {
  const total = Object.values(counts).reduce((n, c) => n + c, 0)
  const facets = [{ value: "all", label: "All types", count: total }].concat(
    KIND_ORDER.filter((k) => counts[k]).map((k) => ({ value: k, label: KIND_SECTION[k], count: counts[k] })),
  )

  // shown for a single kind too: a toolbar that only appears with a selection pushes the list down
  const choosable = total > 0 || kind !== "all"
  // children come as `cond && <X />`: false ones are nothing, not a toolbar
  const actions = Children.toArray(children).length > 0
  if (!choosable && !actions) return null

  const picker = (
    <SimpleSelect
      label="Filter by type"
      value={kind}
      onChange={onKind}
      icon={small && <ListFilterIcon className="size-4" aria-hidden="true" />}
      // the bulk actions take its place, so the list below stays where it is
      className={cn("shrink-0 group-has-[[role=region]]:hidden", small && kind !== "all" && "border-foreground/50 bg-soft-strong dark:bg-soft-strong")}
      options={facets.map((f) => ({ value: f.value, label: `${f.label} (${f.count})` }))}
    />
  )
  if (small) return picker

  return (
    <div className="group flex min-h-9.5 min-w-0 flex-1 flex-wrap items-center justify-between gap-2 pointer-coarse:min-h-11">
      {choosable && picker}
      {children}
    </div>
  )
}
