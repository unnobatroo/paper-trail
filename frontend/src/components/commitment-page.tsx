import { ArrowLeftIcon, ClipboardCheckIcon, LinkIcon } from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { Receipt } from "@/components/receipt"
import { SourcePage } from "@/components/source-page"
import { DeadlineBadge } from "@/components/deadline-badge"
import { ToneBadge, ToneDot } from "@/components/tone-badge"
import { Fact, Facts, PaperTrail, TrailFacts } from "@/components/trail-detail"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { commitmentPath, inApp } from "@/lib/in-app"
import { KIND_LABEL, day, pageLink } from "@/lib/labels"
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
    <article aria-labelledby="commitment-title" className="@container mx-auto flex max-w-7xl flex-col gap-5 p-3 md:p-5">
      <Card className="items-start gap-3">
        <a
          href="?view=overview"
          onClick={inApp(onOverview)}
          className="type-secondary inline-flex min-h-6 items-center gap-1 rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none print:hidden"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          All commitments
        </a>
        <p className="type-label">{KIND_LABEL[row.kind] ?? row.kind}</p>
        <h2 id="commitment-title" tabIndex={-1} className="max-w-4xl text-2xl font-semibold tracking-tight text-balance outline-none md:text-3xl">
          <Bilingual text={rowCleanTitle(row, first)} en={first.note?.title_en} />
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {verdict && (
            <ToneBadge tone={verdict.tone}>
              <ToneDot tone={verdict.tone} />
              {verdict.label}
            </ToneBadge>
          )}
          <DeadlineBadge row={row} />
        </div>
        {verdict && <p className="type-secondary max-w-prose text-pretty">{verdict.hint}.</p>}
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
      </Card>

      <div className="grid items-start gap-5 @4xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <Card aria-labelledby="commitment-promise" className="gap-3">
            <h3 id="commitment-promise" className="type-body font-medium">The promise</h3>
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
                  {row.deadline_year && <Fact label="Promised by">{row.deadline_year}</Fact>}
                  <TrailFacts t={t} />
                  {verdict && <Fact label="Sources searched">{searched ? day(searched) : "Not in full yet"}</Fact>}
                </Facts>
              </Card>
              <PaperTrail t={t} quotes />
            </div>
          ))}
          {row.pending.length > 0 && (
            <Card>
              <p className="type-secondary">
                {row.pending.length} possible {row.pending.length === 1 ? "source waits" : "sources wait"} for a person to judge, and{" "}
                {row.pending.length === 1 ? "isn't" : "aren't"} counted as evidence.
              </p>
            </Card>
          )}
        </div>

        <Card aria-labelledby="commitment-source" className="h-[80svh] gap-3 print:hidden">
          <h3 id="commitment-source" className="type-body font-medium">Where the strategy says it</h3>
          <SourcePage key={first.id} candidateId={first.id!} pdfUrl={documents[String(first.document_id)]} page={first.source_page} />
        </Card>
      </div>

      <Card>
        <p className="type-secondary max-w-prose text-pretty">
        Only official sources are searched, and a person confirmed the promise and every source above. That nothing was
        found doesn't prove that nothing was done.
        </p>
      </Card>
    </article>
  )
}
