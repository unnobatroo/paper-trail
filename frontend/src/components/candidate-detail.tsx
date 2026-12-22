import { useEffect, useId, useState } from "react"
import { CheckIcon, PencilIcon, XIcon } from "lucide-react"

import type { Candidate, Commitment, Schemas } from "@/api/client"
import { NoteCard } from "@/components/bilingual"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { SourcePage } from "@/components/source-page"
import { Receipt } from "@/components/receipt"
import { Input } from "@/components/ui/input"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { useMentionDecision } from "@/hooks/use-mention-decision"
import { useCanReview } from "@/lib/can-review"
import { KIND_LABEL, KIND_ORDER, displayTitle } from "@/lib/labels"
import { verified } from "@/lib/rows"
import { isShortcut } from "@/lib/shortcuts"

type Kind = Schemas["CandidateType"]

/** One source mention of a commitment: its status, the quote, and the confirm, reject and edit controls. */
export function CandidateDetail({
  c,
  commitments,
  pdfUrl,
  onDecided,
}: {
  c: Candidate
  commitments: Commitment[]
  /** The strategy PDF this mention was read from, shown at its page next to the decision. */
  pdfUrl?: string
  /** Called once a confirm or reject has gone through, so the workspace can move on to the next row. */
  onDecided?: () => void
}) {
  const { decide, pending } = useMentionDecision()
  const canReview = useCanReview()
  const [editing, setEditing] = useState(false)
  const [kind, setKind] = useState<string>(c.suggested_type)
  const [title, setTitle] = useState(displayTitle(c.normalized_title))
  const [parent, setParent] = useState("0")
  const fieldId = useId()
  const open = c.review_status === "unreviewed"
  const confirmable = canReview && !pending && verified(c)

  // Quick confirm takes the suggestion as it is; the edit form's values count only while it is open.
  const confirm = () =>
    decide(c.id!, "accept", {
      edit: editing ? { kind: kind as Kind, title: title.trim() || undefined, parentId: Number(parent) || undefined } : undefined,
      onDone: onDecided,
    })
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {!open && (
        <Card><p className="type-label">{c.review_status === "accepted" ? "Confirmed as a commitment" : "Rejected"}</p></Card>
      )}
      {open && !verified(c) && (
        <Card>
          <p className="type-secondary text-destructive" role="note">
            This quote wasn't found on its page, so it can't be confirmed.
          </p>
        </Card>
      )}

      <Receipt>{c.source_excerpt}</Receipt>

      {open && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="success" title="Confirm (c)" aria-keyshortcuts="c" onClick={confirm} disabled={!confirmable}>
              <CheckIcon data-icon="inline-start" />
              Confirm
            </Button>
            <Button
              variant="destructive"
              title="Reject (r)"
              aria-keyshortcuts="r"
              disabled={!canReview || pending}
              onClick={reject}
            >
              <XIcon data-icon="inline-start" />
              Reject
            </Button>
            <Button variant="ghost" disabled={!canReview} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
              <PencilIcon data-icon="inline-start" />
              Edit
            </Button>
          </div>

          {editing && (
            <form
              className="layer-surface flex flex-col gap-3 p-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (confirmable && title.trim()) confirm()
              }}
            >
              <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor={`${fieldId}-type`}>Type</FieldLabel>
                <SimpleSelect
                  id={`${fieldId}-type`}
                  label="Type"
                  value={kind}
                  onChange={setKind}
                  options={KIND_ORDER.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${fieldId}-title`}>Title</FieldLabel>
                <Input id={`${fieldId}-title`} name="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${fieldId}-parent`}>Part of</FieldLabel>
                <SimpleSelect
                  id={`${fieldId}-parent`}
                  label="Part of"
                  value={parent}
                  onChange={setParent}
                  options={[
                    { value: "0", label: "— on its own —" },
                    ...commitments.map((m) => ({
                      value: String(m.id),
                      label: `${m.code ? m.code + " · " : ""}${displayTitle(m.title)} [${m.id}]`,
                    })),
                  ]}
                />
              </Field>
              </FieldGroup>
              <div>
                <Button type="submit" size="sm" disabled={!confirmable || !title.trim()}>
                  Save as commitment
                </Button>
              </div>
            </form>
          )}
        </>
      )}

      <NoteCard note={c.note} />

      <SourcePage key={c.id} candidateId={c.id!} pdfUrl={pdfUrl} page={c.source_page} />
    </div>
  )
}
