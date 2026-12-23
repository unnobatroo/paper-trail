/** Display wording for the values the API returns. Presentation only: no rules live here. */

import type { Schemas } from "@/api/client"

export type Tone = "grey" | "blue" | "amber" | "green" | "purple" | "teal" | "red"

export const KIND_LABEL: Record<string, string> = {
  objective: "objective",
  measure: "measure",
  target: "target",
  indicator: "indicator",
  background: "background text",
  unclear: "unclear",
}

export const KIND_SECTION: Record<string, string> = {
  objective: "Objectives",
  target: "Targets",
  measure: "Measures",
  indicator: "Indicators",
  background: "Background",
  unclear: "Unclear",
}

export const KIND_ORDER = ["objective", "target", "measure", "indicator", "background", "unclear"]

export const STAGES = ["confirm", "search", "review", "done", "rejected"] as const
export type Stage = (typeof STAGES)[number]

/** `tab` names the step, `label` a commitment that waits in it. */
export const STAGE_INFO: Record<Stage, { tab: string; label: string; hint: string; tone: Tone }> = {
  confirm: { tab: "Confirm", label: "To confirm", hint: "Check the promise against the strategy", tone: "amber" },
  search: { tab: "Search", label: "To search", hint: "Find official sources", tone: "blue" },
  review: { tab: "Judge", label: "To judge", hint: "Confirm or reject suggested matches", tone: "purple" },
  done: { tab: "Done", label: "Done", hint: "Nothing left to do", tone: "green" },
  rejected: { tab: "Rejected", label: "Rejected", hint: "Not a promise", tone: "grey" },
}

export const STATUS_LABEL: Record<string, string> = {
  announced: "announced",
  planned: "planned",
  in_preparation: "in preparation",
  in_implementation: "in progress",
  completed: "completed",
  budget_evidence: "budget evidence",
  background_only: "background only",
  unknown: "unclear",
}

export const STATUS_SENTENCE: Record<string, string> = {
  announced: "This source announces the work.",
  planned: "This source describes a planned project.",
  in_preparation: "This source says the work is being prepared.",
  in_implementation: "This source says the work is underway.",
  completed: "This source says the work was completed.",
  budget_evidence: "This source reports money figures.",
  background_only: "This looks related, but it's background material.",
  unknown: "This looks related, but it doesn't confirm implementation.",
}

export const STATUS_TONE: Record<string, Tone> = {
  announced: "grey",
  planned: "blue",
  in_preparation: "blue",
  in_implementation: "blue",
  completed: "green",
  budget_evidence: "blue",
  background_only: "grey",
}

export const REL_LABEL: Record<string, string> = {
  direct_implementation: "direct evidence",
  supporting: "supporting",
  budget: "budget",
  related_but_indirect: "related, but indirect",
  probably_unrelated: "probably unrelated",
}

export type Relationship = Schemas["RelationshipType"]

/** In the order of the keys that pick them, 1 to 5. */
export const RELATIONSHIPS = Object.keys(REL_LABEL) as Relationship[]

export const REL_TONE: Record<string, Tone> = {
  direct_implementation: "green",
  supporting: "blue",
  budget: "blue",
  related_but_indirect: "amber",
  probably_unrelated: "grey",
}

export const REL_HELP: Record<string, string> = {
  direct_implementation:
    "The source directly documents work on this promise. It may describe planned, ongoing or completed work; check the excerpt.",
  supporting:
    "The source adds relevant context or supporting detail, but does not directly establish implementation.",
  budget:
    "The source records an estimated cost, approved funding or reported spending. A money figure alone does not prove completion.",
  related_but_indirect:
    "The source concerns related work, but its connection to this promise is indirect.",
  probably_unrelated:
    "The source does not establish a useful relationship to this promise.",
}

/** Which trail group a relationship belongs to; anything unknown counts as supporting. */
export const BUCKET: Record<string, string> = {
  direct_implementation: "Direct evidence",
  budget: "Budget",
  probably_unrelated: "Probably unrelated",
}
export const BUCKET_ORDER = ["Direct evidence", "Supporting", "Budget", "Probably unrelated"]
export const BUCKET_TONE: Record<string, Tone> = {
  "Direct evidence": "green",
  Supporting: "blue",
  Budget: "blue",
  "Probably unrelated": "grey",
}

export const BUDGET_LABEL: Record<string, string> = {
  estimated_cost: "estimated cost",
  initial_appropriation: "budget appropriation",
  amended_appropriation: "amended appropriation",
  contracted_price: "contracted price",
  actual_expenditure: "spent (final accounts)",
  reported_expenditure: "reported spending, unverified",
}

export const FLAG_LABEL: Record<string, string> = {
  regression_warning: "Later amended or cancelled",
  maintenance_only_suspect: "Maybe routine maintenance",
}

export const FLAG_HELP: Record<string, string> = {
  regression_warning:
    "Another official source says the contract or project behind this passage was amended or cancelled. Check before relying on it.",
  maintenance_only_suspect:
    "The passage talks about repairs or maintenance and never about an upgrade. Routine upkeep may not count as climate action.",
}

export const POLARITY_LABEL: Record<string, string> = {
  affirmative: "",
  amendment: "Reports an amendment",
  termination: "Reports a cancellation",
}

/** Strip the Markdown characters and edge punctuation a model leaves in titles. */
export function displayTitle(title: string | null | undefined): string {
  const text = (title ?? "").replace(/[*_#`>]+/g, "").replace(/\s+/g, " ").trim()
  return text.replace(/^[.:–—\-\s]+|[.:–—\-\s]+$/g, "")
}

/**
 * A quote as it should read on screen: one line of text, and the private-use glyphs a PDF's
 * symbol fonts leave behind (U+F0B7 is a bullet) shown as bullets instead of empty boxes, and
 * the parser's own marks ("<!-- page 6 -->", a heading's "##") left out. The stored quote stays exactly as the page
 * had it, since receipts are checked against it.
 */
export function readableQuote(text: string): string {
  return text.replace(/<!--.*?-->/gs, " ").replace(/^[ \t]*#{1,6}[ \t]+/gm, "").replace(/[\uE000-\uF8FF]/g, "•").replace(/\s+/g, " ").trim()
}

/** Whether a quote reads as a sentence: a bare item of a list only names a thing, and says nothing about it. */
export function isSentence(text: string): boolean {
  return /[.!?…]["'“”„’»«]*$/.test(text.trim())
}

/** "100 fa by 2027", or a dash when the target and deadline are unknown. */
export function goal(c: {
  target_value?: number | null
  unit?: string | null
  deadline_year?: number | null
  timeframe?: string | null
}): string {
  const value = [c.target_value ?? null, c.unit || null].filter((x) => x !== null).join(" ")
  const when = c.deadline_year ?? c.timeframe ?? null
  return [value, when].filter((x) => x !== "" && x !== null).join(" by ") || "–"
}

/** A date as the reader's browser writes it, from a date ("2026-12-01") or a moment in time. */
export function day(iso: string): string {
  // a bare date is that day wherever it is read, not midnight in Greenwich
  return new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString(undefined, { dateStyle: "medium" })
}

/** A date in a sentence, in the site's own language: "22 April 2024". */
export function longDay(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString("en-GB", { dateStyle: "long" })
}

/** A label and a link that opens the strategy PDF at the page. */
export function pageLink(docUrl: string | undefined, page: number): { text: string; href?: string } {
  if (!docUrl) return { text: `Source · page ${page}` }
  return { text: `Strategy · page ${page}`, href: `${docUrl.split("#")[0]}#page=${page}` }
}

/**
 * An amount in its own currency, the way the reader's browser writes money (Intl.NumberFormat):
 * "£2,500,000", "HUF 2,000,000". The API keeps the exact decimal; this only displays it.
 */
export function money(amount: string | null | undefined, currency: string, locale?: string): string {
  if (amount == null || amount === "") return ""
  const exact = amount.trim()
  if (!/^-?\d+(\.\d+)?$/.test(exact) || !currency) return amount
  // whole amounts without decimals, others with two: "1 500,50 €", never "1 500,5 €"
  const digits = /^-?\d+(\.0+)?$/.test(exact) ? 0 : 2
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      // the decimal string itself: Intl formats it exactly, a Number would round past 2^53
    }).format(exact as Intl.StringNumericLiteral)
  } catch {
    return `${amount} ${currency}` // a code Intl doesn't know
  }
}

const REPORT_CUES = /strateg|strategy|jelent|report|action.?plan|program/i

/** Planning documents versus concrete project pages. */
export function evidenceKind(url: string, title: string): string {
  return REPORT_CUES.test(url) || REPORT_CUES.test(title) ? "Strategy / report" : "Project / update"
}
