/** Display wording for the values the API returns. Presentation only: no rules live here. */

import type { Schemas } from "@/api/client"

export type Tone = "grey" | "blue" | "amber" | "green" | "purple" | "red"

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
  done: { tab: "Checked", label: "Checked", hint: "Nothing left to judge", tone: "grey" },
  rejected: { tab: "Rejected", label: "Rejected", hint: "Not a promise", tone: "grey" },
}

export const STATUS_SENTENCE: Record<string, string> = {
  announced: "Announces the work.",
  planned: "Describes a plan.",
  in_preparation: "Says the work is being prepared.",
  in_implementation: "Says the work is underway.",
  completed: "Says the work is finished.",
  budget_evidence: "Reports money figures.",
  background_only: "Looks like background.",
  unknown: "Looks related, but shows no work done.",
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

export const REL_HELP: Record<string, string> = {
  direct_implementation:
    "The source shows that this commitment, or part of it, was carried out, is running or was formally decided. A plan or a proposal is supporting evidence.",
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

/** A source that is the council's word about itself. */
export const OWN_REPORT = "Council’s own progress report"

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

/** A passage cut out of a page can start in the middle of a word: that part is left out, and marked. */
export const fromAWord = (text: string) => text.replace(/^\s*\p{Ll}\S*\s+(?=\S)/u, "… ")

/** How long a stored passage can be, less what was trimmed off it: the text of a page is cut there, in the middle of a word too. */
const CUT_AT = 2300

/** A passage that was cut off ends with its last whole word, and says that it goes on. */
export const toAWord = (text: string) => text.length > CUT_AT && !isSentence(text) ? text.replace(/\s+\S*\s*$/u, " …") : text

/** A long quote in the paragraphs it had, where its line breaks tell them: the ones a PDF makes in a sentence don't. */
export const paragraphsOf = (text: string): string[] =>
  text.split(/\n\s*\n|(?<=[.!?…”"])[ \t]*\n(?=\s*[\p{Lu}•–-])/u).map(readableQuote).filter(Boolean)

/** Whether a quote reads as a sentence: a bare item of a list only names a thing, and says nothing about it. */
export function isSentence(text: string): boolean {
  return /[.!?…]["'“”„’»«]*$/.test(text.trim())
}

/** Whether a passage says anything its source's title doesn't: some are the title again, or the title twice and the day of the last update. */
export function saysMore(quote: string, title: string | null | undefined): boolean {
  const wordsOf = (text: string) => text.toLocaleLowerCase().match(/\p{L}+/gu) ?? []
  const name = new Set(wordsOf(title ?? ""))
  const words = wordsOf(readableQuote(quote))
  const fresh = new Set(words.filter((word) => !name.has(word)))
  const twice = words.length - fresh.size >= 1.5 * wordsOf(title ?? "").length
  return !name.size || fresh.size > (twice ? 5 : 0)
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

/** The address that opens the strategy's PDF at the page, when the strategy has one. */
export function pageLink(docUrl: string | undefined, page: number): string | undefined {
  return docUrl && `${docUrl.split("#")[0]}#page=${page}`
}

/** "1 match", "3 matches". */
export function counted(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** The figures of a source or a promise, a line for each kind. As written in the source where one couldn't be read exactly. */
export function sums(budgets: Schemas["BudgetRecord"][]): string[] {
  return [...new Set(budgets.map((b) => b.kind))].map((kind) => {
    const all = budgets.filter((b) => b.kind === kind)
    const amounts = [...new Set(all.map((b) => `${b.amount_native ? money(b.amount_native, b.currency) : b.amount_raw}${b.fiscal_year ? ` (${b.fiscal_year})` : ""}`))]
    const label = BUDGET_LABEL[kind] ?? kind
    return `${label[0].toUpperCase()}${label.slice(1)}: ${amounts.slice(0, 4).join("; ")}${amounts.length > 4 ? ` and ${amounts.length - 4} more` : ""}`
  })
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
/** Why a source was suggested, in plain words: the matching writes its reasons down for whoever builds it. */
const REASONS: [RegExp, string][] = [
  [/^the text is a close match/, "Its words are close to the promise."],
  [/^the text is fairly similar/, "Its words are fairly close to the promise."],
  [/^some text overlap/, "It shares some words with the promise."],
  [/^little text in common/, "It shares few words with the promise."],
  [/^names the same organisation: (.+)/, "Both name $1."],
  [/^same place: (.+)/, "Same place: $1."],
  [/^same year: (.+)/, "Same year: $1."],
  [/^published (\d+)/, "Published in $1, before the strategy."],
  [/^the passage reports an? (\w+), not progress/, "It reports a change to a contract, not progress."],
  [/^Jev isn't sure/, "It may be about another project."],
  [/^a reader sent this page/, "A reader sent it."],
]
// left out: bare numbers, as the match in per cent stands at the decision, and what the source's warnings and sums say
const SILENT = /^(relevance |Jev: |the page mentions a money figure|repair or maintenance|the contract or project was later)/

export const whySuggested = (reasons: string[]) =>
  reasons.filter((r) => !SILENT.test(r)).map((r) => {
    const known = REASONS.find(([is]) => is.test(r))
    return known ? r.replace(new RegExp(`${known[0].source}.*`), known[1]) : `${r[0].toUpperCase()}${r.slice(1)}.`
  }).join(" ")

export function evidenceKind(url: string, title: string): string {
  return REPORT_CUES.test(url) || REPORT_CUES.test(title) ? "Strategy / report" : "Project / update"
}
