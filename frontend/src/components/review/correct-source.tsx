import { useId, useState } from "react"
import { PenLineIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { RelationshipChoice } from "@/components/review/relationship-choice"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import type { Relationship } from "@/lib/labels"

/** What the API takes. */
const LONGEST_REASON = 500

type Props = { linkId: number; title: string; relationship: Relationship }

/** Changes how a confirmed source relates to its promise, or takes it back, and says why in public. */
export function CorrectSource({ linkId, title, relationship }: Props) {
  const id = useId()
  const { decideLink } = useReviewActions()
  const [open, setOpen] = useState(false)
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
          setOpen(false)
        },
      },
    )

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="secondary" size="sm" aria-label={`Correct: ${title}`} />}><PenLineIcon aria-hidden="true" />Correct</DialogTrigger>
      <DialogContent className="w-[min(52rem,100vw-1.75rem)]">
        <DialogHeader>
          <DialogTitle>Correct this source</DialogTitle>
          <DialogDescription className="line-clamp-2">{title}</DialogDescription>
        </DialogHeader>
        <div className="@container grid gap-2.5">
          <h3 id={`${id}-relates`} className="font-[600]">How does it relate?</h3>
          <RelationshipChoice value={picked} onChange={setPicked} labelledBy={`${id}-relates`} disabled={decideLink.isPending} />
        </div>
        {published && (
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-reason`} className="font-[600]">Why? <span className="font-normal text-muted-foreground">Optional</span></label>
            <textarea
              id={`${id}-reason`}
              aria-describedby={`${id}-public`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={LONGEST_REASON}
              className="field-sizing-content min-h-22 w-full resize-none rounded-[0.625rem] bg-background px-4 py-3 outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring"
            />
            <p id={`${id}-public`} className="flex justify-between gap-4 text-sm">
              <span><b className="font-[640]">This will be public.</b> Anyone can read it under What changed and on the promise’s page.</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">{reason.length} of {LONGEST_REASON}</span>
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2.5 narrow:*:flex-auto">
          <Button size="pill" disabled={decideLink.isPending || picked === relationship} onClick={() => save("accept")}>Save correction</Button>
          {published && <Button size="pill" variant="secondary" disabled={decideLink.isPending} onClick={() => save("reject")}><Undo2Icon aria-hidden="true" />Take it back</Button>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
