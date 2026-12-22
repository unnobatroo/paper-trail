import { useEffect, useState, type ReactNode } from "react"
import { CheckIcon, FileTextIcon, PencilIcon, XIcon } from "lucide-react"

import type { Candidate, Commitment, WorkspaceRow } from "@/api/client"
import { ModelNote } from "@/components/bilingual"
import { ActionCard, Key } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { EditForm, type Edit } from "@/components/review/edit-form"
import { PromiseCard } from "@/components/review/promise-card"
import { SourcePage } from "@/components/source-page"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { useMentionDecision } from "@/hooks/use-mention-decision"
import { useCanReview } from "@/lib/can-review"
import { verified } from "@/lib/rows"
import { isShortcut } from "@/lib/shortcuts"

type Props = {
  row: WorkspaceRow
  mention: Candidate
  picker?: ReactNode
  commitments: Commitment[]
  /** The strategy PDF this mention was read from, shown at its page next to the decision. */
  pdfUrl?: string
  position?: string
  /** Called once a confirm or reject has gone through, so the next row can take its place. */
  onDecided?: () => void
}

/** A passage that may be a promise, beside the page it was read from: confirm it, reject it, or correct it first. */
export function MentionDesk({ row, mention: c, picker, commitments, pdfUrl, position, onDecided }: Props) {
  const { decide, pending } = useMentionDecision()
  const canReview = useCanReview()
  const [editing, setEditing] = useState(false)
  const open = c.review_status === "unreviewed"
  const confirmable = canReview && !pending && verified(c)

  // Quick confirm takes the suggestion as it is; the edit form confirms with its own values.
  const confirm = (edit?: Edit) => decide(c.id!, "accept", { edit, onDone: onDecided })
  const reject = () => decide(c.id!, "reject", { onDone: onDecided })

  // c and r decide the mention on screen, but never past an open edit form: its values would be lost
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e) || !open || editing) return
      if (e.key === "c" && confirmable) confirm()
      else if (e.key === "r" && canReview) reject()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <Desk
      action={open ? (
        <ActionCard
          aria-label="Decision"
          aside={position}
          buttons={
            <>
              {/* while the form is open its own button confirms, with what it holds */}
              <Button size="lg" variant="success" title="Confirm (c)" aria-label="Confirm" aria-keyshortcuts="c" disabled={!confirmable || editing} onClick={() => confirm()}>
                <CheckIcon />
                Confirm
                <Key>c</Key>
              </Button>
              <Button size="lg" variant="destructive" title="Reject (r)" aria-label="Reject" aria-keyshortcuts="r" disabled={!canReview || pending} onClick={reject}>
                <XIcon />
                Reject
                <Key>r</Key>
              </Button>
              <Button size="lg" variant="ghost" disabled={!canReview} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
                <PencilIcon />
                Edit
              </Button>
            </>
          }
        >
          {!verified(c) && <p role="note" className="text-destructive">This quote wasn't found on its page, so it can't be confirmed.</p>}
        </ActionCard>
      ) : undefined}
    >
      <PromiseCard row={row} mention={c} pdfUrl={pdfUrl} quote={c.source_excerpt} picker={picker}>
        {!open && <p className="text-sm text-muted-foreground">{c.review_status === "accepted" ? "Confirmed as a commitment" : "Rejected"}</p>}
        {open && editing && <EditForm mention={c} commitments={commitments} confirmable={confirmable} onSave={confirm} />}
        <ModelNote note={c.note} />
      </PromiseCard>
      <Card aria-labelledby="desk-page" className="min-h-[70svh] gap-0 overflow-hidden! p-0!">
        <CardTitle id="desk-page" icon={FileTextIcon} className="px-4.5 py-3.5">In the strategy</CardTitle>
        <SourcePage key={c.id} candidateId={c.id!} pdfUrl={pdfUrl} page={c.source_page} flush />
      </Card>
    </Desk>
  )
}
