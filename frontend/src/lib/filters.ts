/** What the list of promises can be narrowed to, by its address. */

import type { WorkspaceRow } from "@/api/client"
import { day } from "@/lib/labels"
import { RESULTS } from "@/lib/results"

/** The deadlines worth narrowing to; the API decides which promise has which. */
export const DEADLINES: { key: "passed" | "soon"; label: string }[] = [
  { key: "passed", label: "Deadline passed" },
  { key: "soon", label: "Due this year or next" },
]

/** A day from the address ("2026-12-01"), or nothing: anyone can type anything there. */
export function asDay(value: string | null): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : ""
}

/** How many of a row's sources a person confirmed on or after a day ("2026-12-01"), in the reader's time zone. */
export function newSources(row: WorkspaceRow, since: string): number {
  const from = new Date(`${since}T00:00`)
  return row.trail.flatMap((t) => t.confirmed_at).filter((at) => at !== null && new Date(at) >= from).length
}

export type Topic = { code: string; label: string }

/** Where a promise goes whose title names none of the profile's topics. */
export const NO_TOPIC: Topic = { code: "other", label: "Everything else" }

/** The topic an address names, when this deployment has it. */
export const topicOf = (code: string | null, topics: Topic[]): Topic | null =>
  topics.length ? [...topics, NO_TOPIC].find((t) => t.code === code) ?? null : null

/** The year an address names ("2030"), or "none" for promises without one. */
export const yearOf = (value: string | null): number | "none" | null =>
  value === "none" ? "none" : value && /^\d{4}$/.test(value) ? Number(value) : null

/** What the list of promises can be narrowed to; none, or an empty day, narrows nothing. */
export type ListFilter = {
  /** With one of these results, about one of these topics. */
  results: (typeof RESULTS)[number][]
  topics: Topic[]
  by: number | "none" | null
  due: (typeof DEADLINES)[number] | null
  /** A day ("2026-12-01"): only promises with a source confirmed since. */
  since: string
}

/** Whether a promise is in the list as narrowed. */
export const passes = (row: WorkspaceRow, f: ListFilter): boolean =>
  (!f.results.length || f.results.some((r) => r.key === row.verdict)) &&
  (!f.topics.length || f.topics.some((t) => t.code === (row.topic ?? NO_TOPIC.code))) &&
  (!f.by || (row.deadline_year ?? "none") === f.by) &&
  (!f.due || row.deadline === f.due.key) &&
  (!f.since || newSources(row, f.since) > 0)

/** What the list is narrowed to, in words; empty when it shows everything. */
export const narrowedTo = (f: ListFilter, q: string): string =>
  [
    ...f.topics.map((t) => t.label),
    ...f.results.map((r) => r.label),
    f.by && (f.by === "none" ? "No deadline" : `By ${f.by}`),
    f.due?.label,
    f.since && `New evidence since ${day(f.since)}`,
    q && `“${q}”`,
  ].filter(Boolean).join(" · ")
