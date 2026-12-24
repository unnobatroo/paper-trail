import type { Candidate, LinkView, WorkspaceOut, WorkspaceRow } from "@/api/client"
import type { CityPromise } from "@/lib/promises"

/** A candidate with sensible defaults; override what the test cares about. */
export function candidate(over: Partial<Candidate> = {}): Candidate {
  return {
    id: 1,
    document_id: 1,
    suggested_type: "measure",
    text: "Fák ültetése a kerületben",
    normalized_title: "Fák ültetése",
    source_page: 6,
    source_excerpt: "Fák ültetése a kerületben",
    review_status: "unreviewed",
    excerpt_on_page: true,
    code: null,
    responsible_org: null,
    timeframe: null,
    deadline_year: null,
    unit: null,
    target_value: null,
    note: null,
    ...over,
  } as Candidate
}

/** A workspace row in the "to confirm" stage. */
export function row(over: Partial<WorkspaceRow> = {}): WorkspaceRow {
  const group = over.group ?? [candidate()]
  return {
    id: group[0].id!,
    title: group[0].normalized_title,
    kind: "measure",
    stage: "confirm",
    group,
    commitments: [],
    trail: [],
    pending: [],
    evidence: 0,
    searchable: true,
    heading: false,
    verdict: null,
    done_at: null,
    contract_changed: false,
    searched: false,
    deadline_year: null,
    deadline: null,
    topic: null,
    ...over,
  } as WorkspaceRow
}

/** A match waiting to be judged: a source that may be about the commitment. */
export function match(id: number, score: number, title: string): LinkView {
  return {
    link: {
      id, commitment_id: 1, evidence_id: id, features: {}, score, suggested_relationship: "supporting",
      reasons: ["same place"], relationship: null, review_status: "unreviewed",
    },
    evidence: {
      id, commitment_id: 1, url: `https://city.example/${id}`, title, publisher: "City", published_on: "2025-01-01",
      snippet: "", organisations: [], locations: [], dates_mentioned: [], status_hint: "completed",
      status_excerpt: "The trees were planted.", polarity: "affirmative", flags: [], procurement_ids: [], parcels: [],
    },
    budgets: [],
    note: null,
  } as unknown as LinkView
}

export function workspace(rows: WorkspaceRow[]): WorkspaceOut {
  const counts = { confirm: 0, search: 0, review: 0, done: 0, rejected: 0 }
  rows.forEach((r) => (counts[r.stage] += 1))
  return { rows, stage_counts: counts, hidden_headings: {}, commitments: [], documents: { "1": "https://example.org/strategy.pdf" } }
}

/** A promise as the public pages show it, its sentence marked on its page. */
export function promise(id: number, over: Partial<CityPromise> = {}): CityPromise {
  const mention = candidate({ id, review_status: "accepted", source_page: id })
  return {
    id, mention, row: row({ group: [mention], verdict: "gap" }),
    title: "Fák ültetése a kerületben", quote: "Fák ültetése a kerületben", words: "fak ultetese a keruletben",
    page: id, topic: "green", result: "gap", lines: [0.3, 0.32, 0.34].map((y) => ({ x: 0.1, y, w: 0.8, h: 0.02 })),
    ...over,
  }
}
