import { FilterPill } from "@/components/filter-pill"
import { KindIcon } from "@/components/kind-label"
import { KIND_ORDER, KIND_SECTION } from "@/lib/labels"

type Props = {
  /** How many commitments each kind has in the current stage and search. */
  counts: Record<string, number>
  /** The ones picked; none means all. */
  kinds: string[]
  onKinds: (kinds: string[]) => void
}

/** Narrows the list to some kinds of promise. Counts stay whole. */
export const KindFilter = ({ counts, kinds, onKinds }: Props) => (
  <FilterPill
    label="Filter by type"
    noun="types"
    choices={KIND_ORDER.map((k) => ({ value: k, label: KIND_SECTION[k], icon: <KindIcon kind={k} />, count: counts[k] ?? 0 }))}
    picked={kinds}
    onPick={onKinds}
  />
)
