import { useId, useState } from "react"
import { PenLineIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { PublicReason } from "@/components/review/public-reason"
import { RelationshipChoice } from "@/components/review/relationship-choice"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import type { Relationship } from "@/lib/labels"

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
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" title="Correct" aria-label={`Correct: ${title}`} className="relative -my-1 -mr-1.5 text-current pointer-coarse:after:absolute pointer-coarse:after:-inset-2" />}><PenLineIcon aria-hidden="true" /></DialogTrigger>
      <DialogContent className="w-[min(52rem,100vw-1.75rem)]">
        <DialogHeader>
          <DialogTitle>Correct this source</DialogTitle>
          <DialogDescription className="line-clamp-2">{title}</DialogDescription>
        </DialogHeader>
        <div className="@container grid gap-2.5">
          <h3 id={`${id}-relates`} className="font-[600]">How does it relate?</h3>
          <RelationshipChoice value={picked} onChange={setPicked} labelledBy={`${id}-relates`} disabled={decideLink.isPending} />
        </div>
        {published && <PublicReason value={reason} onChange={setReason} />}
        <div className="flex flex-wrap gap-2.5 narrow:*:flex-auto">
          <Button size="pill" disabled={decideLink.isPending || picked === relationship} onClick={() => save("accept")}>Save correction</Button>
          {published && <Button size="pill" variant="secondary" disabled={decideLink.isPending} onClick={() => save("reject")}><Undo2Icon aria-hidden="true" />Take it back</Button>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
