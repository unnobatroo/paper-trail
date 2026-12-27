import { useId, useState, type RefObject } from "react"
import { Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { PublicReason, PublicRow } from "@/components/review/public-reason"
import { RelationshipChoice } from "@/components/review/relationship-choice"
import { Button } from "@/components/ui/button"
import { Popover } from "@/components/ui/popover"
import type { Relationship } from "@/lib/labels"

type Props = {
  linkId: number
  relationship: Relationship
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What opens it, and has the focus again after it. */
  button: RefObject<HTMLButtonElement | null>
}

/** Changes how a confirmed source relates to its promise, or takes it back, and says why in public. What is typed stays when it is closed. */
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
          toast.success(decision === "accept" ? "Source corrected." : "Source taken back.")
          onOpenChange(false)
        },
      },
    )

  const correct = <Button variant="ink" disabled={decideLink.isPending || picked === relationship} onClick={() => save("accept")}>Save correction</Button>
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <NoteCard title="Correct this source" anchor={button} finalFocus={button} className="w-[min(31rem,100vw-1.25rem)]">
        <span id={`${id}-relates`} hidden>How does it relate?</span>
        <RelationshipChoice slim value={picked} onChange={setPicked} labelledBy={`${id}-relates`} disabled={decideLink.isPending} />
        {published ? (
          <PublicReason id={`${id}-public`} value={reason} onChange={setReason}>
            <Button variant="ghost" disabled={decideLink.isPending} onClick={() => save("reject")}><Undo2Icon aria-hidden="true" />Take it back</Button>
            {correct}
          </PublicReason>
        ) : <PublicRow>{correct}</PublicRow>}
      </NoteCard>
    </Popover>
  )
}
