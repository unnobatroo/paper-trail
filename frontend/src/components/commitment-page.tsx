import { ArrowLeftIcon, CalendarIcon, ClipboardCheckIcon, FileTextIcon, LinkIcon, QuoteIcon, ScaleIcon, ScanSearchIcon } from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { BADGE_TRIGGER, Explained, InfoTip } from "@/components/info-tip"
import { KindLabel } from "@/components/kind-label"
import { Receipt } from "@/components/receipt"
import { SourcePage } from "@/components/source-page"
import { DeadlineBadge } from "@/components/deadline-badge"
import { ToneBadge } from "@/components/tone-badge"
import { Fact, Facts, PaperTrail, TrailFacts } from "@/components/trail-detail"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { commitmentPath, inApp } from "@/lib/in-app"
import { day, pageLink } from "@/lib/labels"
import { VERDICTS, verdictOf } from "@/lib/overview"
import { rowCleanTitle } from "@/lib/rows"

type Props = {
  row: WorkspaceRow
  documents: Record<string, string>
  onOverview: () => void
  /** Open it where it can be worked on. */
  onReview: () => void
}

/**
 * One commitment on a page of its own, to link to and to cite: the promise in the strategy's
 * words, the page it stands on, and the sources a person confirmed. Suggested matches are never
 * shown as evidence here, only counted as open work.
 */
export function CommitmentPage({ row, documents, onOverview, onReview }: Props) {
  const promises = row.group.filter((m) => m.review_status === "accepted")
  const first = promises[0]
  const verdict = VERDICTS.find((v) => v.key === verdictOf(row))
  // the last search counts only once every part of the row was searched
  const searched = row.searched ? row.commitments.flatMap((c) => c.searched_at ?? []).sort().at(-1) : undefined

  // built from the row alone, so whatever else the address holds stays out of the link
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(new URL(commitmentPath(row.id), window.location.href).href)
      toast.success("Link copied.")
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar instead.")
    }
  }

  return (
    <article aria-labelledby="commitment-title" className="@container flex flex-col gap-5 p-3 md:p-5">
      <Card className="items-start gap-3">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <a
            href="?view=overview"
            onClick={inApp(onOverview)}
            className="type-secondary inline-flex min-h-6 pointer-coarse:min-h-11 items-center gap-1 rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none print:hidden"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            All commitments
          </a>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button size="sm" variant="outline" onClick={() => void copyLink()}>
              <LinkIcon data-icon="inline-start" />
              Copy link
            </Button>
            <Button size="sm" variant="ghost" onClick={onReview}>
              <ClipboardCheckIcon data-icon="inline-start" />
              Open in Review
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="type-label"><KindLabel kind={row.kind} /></p>
          {verdict && (
            <Explained
              about={verdict.label}
              info={`${verdict.hint}. Only official sources are searched, and a person confirmed the promise and every source shown.`}
              className={BADGE_TRIGGER}
            >
              <ToneBadge tone={verdict.tone}>
                <verdict.icon aria-hidden="true" />
                {verdict.label}
              </ToneBadge>
            </Explained>
          )}
          <DeadlineBadge row={row} explained />
        </div>
        <h2 id="commitment-title" tabIndex={-1} className="max-w-4xl text-2xl font-semibold tracking-tight text-balance outline-none md:text-3xl">
          <Bilingual text={rowCleanTitle(row, first)} en={first.note?.title_en} />
        </h2>
      </Card>

      <div className="grid items-start gap-5 @4xl:grid-cols-2 @7xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card aria-labelledby="commitment-promise" className="gap-3">
            <CardTitle id="commitment-promise" icon={QuoteIcon}>The promise</CardTitle>
            {promises.map((m) => {
              const page = pageLink(documents[String(m.document_id)], m.source_page)
              return (
                <div key={m.id} className="flex flex-col gap-1">
                  <Receipt className="self-stretch">{m.source_excerpt}</Receipt>
                  <p className="type-label">
                    {page.href ? (
                      <a href={page.href} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
                        {page.text}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : (
                      page.text
                    )}
                  </p>
                </div>
              )
            })}
          </Card>

          {row.trail.map((t) => (
            <div key={t.commitment.id} className="flex flex-col gap-5">
              <Card aria-label="On record">
                <Facts>
                  {row.deadline_year && <Fact icon={CalendarIcon} label="Promised by">{row.deadline_year}</Fact>}
                  <TrailFacts t={t} />
                  {verdict && <Fact icon={ScanSearchIcon} label="Sources searched">{searched ? day(searched) : "Not in full yet"}</Fact>}
                </Facts>
              </Card>
              <PaperTrail t={t} quotes />
            </div>
          ))}
          {row.pending.length > 0 && (
            <Card>
              <p className="type-secondary flex items-center gap-2">
                <ScaleIcon className="size-4 shrink-0 text-review-ink" aria-hidden="true" />
                {row.pending.length} possible {row.pending.length === 1 ? "source" : "sources"} still to judge
                <InfoTip about="Possible sources">Found by the search. They count as evidence only once a person confirms them.</InfoTip>
              </p>
            </Card>
          )}
          <Card>
            <p className="type-secondary">No evidence found doesn't prove that nothing was done.</p>
          </Card>
        </div>

        <Card aria-labelledby="commitment-source" className="h-[80svh] gap-3 @4xl:sticky @4xl:top-5 print:hidden">
          <CardTitle id="commitment-source" icon={FileTextIcon}>In the strategy</CardTitle>
          <SourcePage key={first.id} candidateId={first.id!} pdfUrl={documents[String(first.document_id)]} page={first.source_page} />
        </Card>
      </div>
    </article>
  )
}
