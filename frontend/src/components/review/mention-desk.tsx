import { useState, type ReactNode } from "react"
import { CheckIcon, PencilIcon, XIcon } from "lucide-react"

import type { Candidate, Commitment, WorkspaceRow } from "@/api/client"
import { ModelNote } from "@/components/bilingual"
import { ActionCard, Key } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { EditForm, type Edit } from "@/components/review/edit-form"
import { Half } from "@/components/review/half"
import { PromiseHalf } from "@/components/review/promise-half"
import { SourcePage } from "@/components/source-page"
import { Button } from "@/components/ui/button"
import { useMentionDecision } from "@/hooks/use-mention-decision"
import { useShortcut } from "@/hooks/use-shortcut"
import { useCanReview } from "@/lib/can-review"
import { pageLink } from "@/lib/labels"
import { verified } from "@/lib/rows"
import { CONFIRMED, REJECTED, type VerdictStamp } from "@/lib/verdict-stamp"

type Props = {
  row: WorkspaceRow
  mention: Candidate
  picker?: ReactNode
  commitments: Commitment[]
  /** The strategy PDF this mention was read from, shown at its page next to the decision. */
  pdfUrl?: string
  position?: string
  /** The one before it is still being stamped: nothing can be decided yet. */
  covered: boolean
  /** Called once a confirm or reject has gone through, so the next row can take its place. */
  onDecided: (stamp: VerdictStamp) => void
}

/** A passage that may be a promise, beside the page it was read from: confirm it, reject it, or correct it first. */
export function MentionDesk({ row, mention: c, picker, commitments, pdfUrl, position, covered, onDecided }: Props) {
  const { decide, pending } = useMentionDecision()
  const canReview = useCanReview()
  const [editing, setEditing] = useState(false)
  const open = c.review_status === "unreviewed"
  const confirmable = canReview && !pending && verified(c)

  // Quick confirm takes the suggestion as it is; the edit form confirms with its own values.
  const confirm = (edit?: Edit) => decide(c.id!, "accept", { edit, onDone: () => onDecided(CONFIRMED) })
  const reject = () => decide(c.id!, "reject", { onDone: () => onDecided(REJECTED) })

  // c and r decide the mention on screen, but never past an open edit form: its values would be lost
  const byKey = open && !editing && !covered
  useShortcut("c", () => confirm(), byKey && confirmable)
  useShortcut("r", reject, byKey && canReview)

  return (
    <Desk
      action={open ? (
        <ActionCard
          aria-label="Decision"
          aside={position}
          question={!verified(c) && <p role="note" className="text-destructive">This quote wasn't found on its page, so it can't be confirmed.</p>}
          buttons={
            <>
              {/* while the form is open its own button confirms, with what it holds */}
              <Button size="lg" title="Confirm (c)" aria-keyshortcuts="c" disabled={!confirmable || editing} onClick={() => !covered && confirm()}>
                <CheckIcon strokeWidth={2.6} />
                Confirm
                <Key>C</Key>
              </Button>
              <Button size="lg" variant="secondary" title="Reject (r)" aria-keyshortcuts="r" disabled={!canReview || pending} onClick={() => !covered && reject()}>
                <XIcon strokeWidth={2.4} />
                Reject
                <Key>R</Key>
              </Button>
              <Button size="lg" variant="ghost" disabled={!canReview} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
                <PencilIcon />
                Edit
              </Button>
            </>
          }
        />
      ) : undefined}
    >
      <PromiseHalf row={row} mention={c} pdfUrl={pdfUrl} quote={c.source_excerpt} picker={picker} stamped>
        {!open && <p className="text-sm text-muted-foreground">{c.review_status === "accepted" ? "Confirmed as a commitment" : "Rejected"}</p>}
        {open && editing && <EditForm mention={c} commitments={commitments} confirmable={confirmable} onSave={confirm} />}
        <ModelNote note={c.note} />
      </PromiseHalf>
      <Half
        side="right"
        labelledBy="desk-page"
        bar={{ title: `Climate strategy, page ${c.source_page}`, href: pageLink(pdfUrl, c.source_page).href }}
        picture={
          <div className="flex min-h-0 flex-1 flex-col overflow-clip rounded-b-[inherit] compact:min-h-[70svh]">
            <h2 id="desk-page" className="sr-only">In the strategy</h2>
            <SourcePage key={c.id} candidateId={c.id!} pdfUrl={pdfUrl} page={c.source_page} />
          </div>
        }
      />
    </Desk>
  )
}
