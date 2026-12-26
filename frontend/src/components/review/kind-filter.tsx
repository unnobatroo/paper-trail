import { FilterPill } from "@/components/filter-pill"
import { KindIcon } from "@/components/kind-label"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  kind: string
  onKind: (kind: string) => void
}

/** Narrows the list to one kind of promise. Counts stay whole. */
export const KindFilter = ({ counts, kind, onKind }: Props) => (
  <FilterPill
    label="Filter by type"
    all="All types"
    choices={KIND_ORDER.map((k) => ({ value: k, label: KIND_SECTION[k], icon: <KindIcon kind={k} />, count: counts[k] ?? 0 }))}
    value={kind}
    onChange={(k) => onKind(k ?? "all")}
  />
)
