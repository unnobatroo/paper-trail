import { useId, useState, type KeyboardEvent, type RefObject } from "react"
import { Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { PublicReason, PublicRow } from "@/components/review/public-reason"
import { RelationshipChoice } from "@/components/review/relationship-choice"
import { Button } from "@/components/ui/button"
import { Popover } from "@/components/ui/popover"
import { RELATIONSHIPS, type Relationship } from "@/lib/labels"

type Props = {
  linkId: number
  relationship: Relationship
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What opens it, and has the focus again after it. */
  button: RefObject<HTMLButtonElement | null>
}

/** Changes how a confirmed source relates to its promise, or takes it back, and says why in public. What is typed stays when it is closed, and goes with Cancel. */
export function CorrectSource({ linkId, relationship, open, onOpenChange, button }: Props) {
  const id = useId()
  const { decideLink } = useReviewActions()
  const [picked, setPicked] = useState(relationship)
  const [reason, setReason] = useState("")
  // an unrelated source was never shown as one, so there is nothing published to explain or take back
  const published = relationship !== "probably_unrelated"

  const save = (decision: "accept" | "reject") =>
    decideLink.mutate(
      { id: linkId, decision, relationship: decision === "accept" ? picked : undefined, reason: published ? reason.trim() || undefined : undefined },
      {
        onSuccess: () => {
          toast.success(decision === "accept" ? "Source corrected." : "Source removed.")
          onOpenChange(false)
        },
      },
    )

  // the page's own keys rest while a card is open
  const pickByKey = (e: KeyboardEvent) => {
    const answer = RELATIONSHIPS[Number(e.key) - 1]
    if (answer && !decideLink.isPending && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLTextAreaElement)) setPicked(answer)
  }

  const correct = <Button variant="ink" disabled={decideLink.isPending || picked === relationship} onClick={() => save("accept")} aria-label="Save correction"><span>Save<span className="narrow:hidden"> correction</span></span></Button>
  const cancel = () => {
    setPicked(relationship)
    setReason("")
    onOpenChange(false)
  }
  const buttons = <><Button variant="ghost" className="narrow:px-2.5" onClick={cancel}>Cancel</Button>{correct}</>
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <NoteCard cancels title="Correct this source" anchor={button} finalFocus={button} className="w-[min(44rem,100vw-1.25rem)]" onKeyDown={pickByKey}>
        <span id={`${id}-relates`} hidden>How does it relate?</span>
        <div className="@container">
          <RelationshipChoice inCard keys value={picked} onChange={setPicked} labelledBy={`${id}-relates`} disabled={decideLink.isPending} />
        </div>
        {published ? (
          <PublicReason id={`${id}-public`} value={reason} onChange={setReason}>
            <Button variant="ghost" className="narrow:px-2.5" aria-label="Remove source" disabled={decideLink.isPending} onClick={() => save("reject")}><Undo2Icon aria-hidden="true" />Remove</Button>
            {buttons}
          </PublicReason>
        ) : <PublicRow>{buttons}</PublicRow>}
      </NoteCard>
    </Popover>
  )
}
