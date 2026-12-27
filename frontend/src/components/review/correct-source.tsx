import { useId, useState, type RefObject } from "react"
import { Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { PublicReason } from "@/components/review/public-reason"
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

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* under the source, which stays in sight and is marked */}
      <NoteCard sheet title="Correct this source" anchor={() => button.current?.closest("article") ?? null} align="start" finalFocus={button}>
        <div className="grid gap-2.5">
          <h3 id={`${id}-relates`} className="font-semibold">How does it relate?</h3>
          <RelationshipChoice slim value={picked} onChange={setPicked} labelledBy={`${id}-relates`} disabled={decideLink.isPending} />
        </div>
        {published && <PublicReason value={reason} onChange={setReason} />}
        <div className="flex flex-wrap gap-2.5">
          <Button size="lg" variant="glass" disabled={decideLink.isPending || picked === relationship} onClick={() => save("accept")}>Save correction</Button>
          {published && <Button size="lg" variant="ghost" disabled={decideLink.isPending} onClick={() => save("reject")}><Undo2Icon aria-hidden="true" />Take it back</Button>}
        </div>
      </NoteCard>
    </Popover>
  )
}
