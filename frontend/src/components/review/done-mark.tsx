import { useState } from "react"
import { CircleCheckIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { PublicNote, PublicReason } from "@/components/review/public-reason"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

const MARK = <><CircleCheckIcon aria-hidden="true" />Mark as done</>
const TAKE_BACK = <><Undo2Icon aria-hidden="true" />Take it back</>

type Props = { promiseId: number; title: string; marked: boolean }

/** Says that the whole promise is done, or takes that back. Both are public, so both ask first. */
export function DoneMark({ promiseId, title, marked }: Props) {
  const { setDone } = useReviewActions()
  const [open, setOpen] = useState(false)
  // as it was when the dialog opened, so its words don't change while it closes
  const [done, setDoneTo] = useState(!marked)
  const [reason, setReason] = useState("")

  const save = () =>
    setDone.mutate(
      { id: promiseId, done, reason: done ? undefined : reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(done ? "Marked as done." : "No longer marked as done.")
          setReason("")
          setOpen(false)
        },
      },
    )

  return (
    <Dialog
      open={open}
      onOpenChange={(to) => {
        if (to) setDoneTo(!marked)
        setOpen(to)
      }}
    >
      <DialogTrigger render={<Button variant={marked ? "link" : "secondary"} size="sm" className={marked ? "px-0" : "-my-1"} />}>
        {marked ? TAKE_BACK : MARK}
      </DialogTrigger>
      <DialogContent clipAt={62}>
        <DialogHeader>
          <DialogTitle>{done ? "Is the whole promise done?" : "Take back that it’s done?"}</DialogTitle>
          <DialogDescription className="line-clamp-2">{title}</DialogDescription>
        </DialogHeader>
        {done ? <p className="text-sm"><PublicNote /></p> : <PublicReason value={reason} onChange={setReason} />}
        <Button size="pill" className="justify-self-start narrow:justify-self-stretch" disabled={setDone.isPending} onClick={save}>{done ? MARK : TAKE_BACK}</Button>
      </DialogContent>
    </Dialog>
  )
}
