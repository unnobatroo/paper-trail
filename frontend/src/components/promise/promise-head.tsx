import { ArrowLeftIcon, BookOpenIcon, CalendarOffIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { DeadlineBadge } from "@/components/deadline-badge"
import { KindLabel } from "@/components/kind-label"
import { Explained } from "@/components/tips"
import { Card } from "@/components/ui/card"
import { PROMISES } from "@/lib/address"
import { inApp } from "@/lib/in-app"
import { VERDICTS, verdictOf } from "@/lib/overview"
import { folio, pagesOf, rowCleanTitle } from "@/lib/rows"

type Props = {
  row: WorkspaceRow
  /** The mention that names it. */
  first: Candidate
  onOverview: () => void
}

/** What the page is about: the promise's name, and what the record says about it. */
export function PromiseHead({ row, first, onOverview }: Props) {
  const verdict = VERDICTS.find((v) => v.key === verdictOf(row))
  const pages = pagesOf(row)
  return (
    <Card className="col-span-full items-start gap-2.5">
      <a
        href={PROMISES}
        onClick={inApp(onOverview)}
        className="inline-flex min-h-6 items-center gap-1.5 rounded-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11 print:hidden"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        All promises
      </a>
      <h1 id="commitment-title" tabIndex={-1} className="type-page outline-none">
        <Bilingual text={rowCleanTitle(row, first)} en={first.note?.title_en} />
      </h1>
      <div className="flex flex-wrap gap-2 pt-1">
        {verdict && (
          <Explained
            about={verdict.label}
            info={`${verdict.hint}. Only official sources are searched, and a person confirmed the promise and every source shown. No evidence found doesn't prove that nothing was done.`}
          >
            <Chip tone={verdict.tone} solid>
              <verdict.icon aria-hidden="true" />
              {verdict.label}
            </Chip>
          </Explained>
        )}
        <Chip><KindLabel kind={row.kind} /></Chip>
        <Chip title={pages.length > 3 ? `Pages ${pages.join(", ")}` : undefined}>
          <BookOpenIcon aria-hidden="true" />
          {folio(row)}
        </Chip>
        {row.deadline ? <DeadlineBadge row={row} explained /> : (
          <Chip>
            <CalendarOffIcon aria-hidden="true" />
            No deadline given
          </Chip>
        )}
      </div>
    </Card>
  )
}
