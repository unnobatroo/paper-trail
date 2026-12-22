import { Children, type ReactNode } from "react"

import { SimpleSelect } from "@/components/simple-select"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  kind: string
  onKind: (kind: string) => void
  /** What to do with the selection, shown on the same line when there is one. */
  children?: ReactNode
}

/** The list's own toolbar: narrow it to one kind (counts stay whole), or act on the selection. */
export function KindFilter({ counts, kind, onKind, children }: Props) {
  const total = Object.values(counts).reduce((n, c) => n + c, 0)
  const facets = [{ value: "all", label: "All types", count: total }].concat(
    KIND_ORDER.filter((k) => counts[k]).map((k) => ({ value: k, label: KIND_SECTION[k], count: counts[k] })),
  )

  // "All" plus a single kind is no choice at all; but a kind that is already chosen can always be undone
  const choosable = facets.length > 2 || kind !== "all"
  // children come as `cond && <X />`: false ones are nothing, not a toolbar
  const actions = Children.toArray(children).length > 0
  if (!choosable && !actions) return null

  return (
    <div className="group flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-3 pb-2">
      {choosable && (
        <SimpleSelect
          label="Filter by type"
          value={kind}
          onChange={onKind}
          // in a narrow list the bulk actions take its place, so the list below stays where it is
          className="h-8 min-w-40 @max-xl:group-has-[[role=region]]:hidden"
          options={facets.map((f) => ({ value: f.value, label: `${f.label} (${f.count})` }))}
        />
      )}
      {children}
    </div>
  )
}
