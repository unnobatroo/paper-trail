import { useId, useState } from "react"
import { CircleCheckIcon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { useReviewActions } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { PublicReason, PublicRow } from "@/components/review/public-reason"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const MARK = <><CircleCheckIcon aria-hidden="true" />Mark as done</>
const UNMARK = <><Undo2Icon aria-hidden="true" />Unmark as done</>

type Props = { promiseId: number; title: string; marked: boolean }

/** Says that the whole promise is done, or takes that back. Both are public, so both ask first. */
export function DoneMark({ promiseId, title, marked }: Props) {
  const id = useId()
  const { setDone } = useReviewActions()
  const [open, setOpen] = useState(false)
  // as it was when the card opened, so its words don't change while it closes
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

  const cancel = <PopoverClose render={<Button variant="ghost" />} onClick={() => setReason("")}>Cancel</PopoverClose>
  const confirm = <Button variant="ink" disabled={setDone.isPending} onClick={save}>{done ? MARK : UNMARK}</Button>
  return (
    <Popover
      open={open}
      onOpenChange={(to) => {
        if (to) setDoneTo(!marked)
        setOpen(to)
      }}
    >
      <PopoverTrigger render={<Button variant={marked ? "link" : "ghost"} size="sm" className={cn("pointer-coarse:h-11", marked ? "px-0" : "-mr-3")} />}>
        {marked ? UNMARK : MARK}
      </PopoverTrigger>
      <NoteCard cancels headline title={done ? "Is the whole promise done?" : "Unmark it as done?"} text={<span className="line-clamp-2">{title}</span>} align="start">
        {done ? <PublicRow>{cancel}{confirm}</PublicRow> : <PublicReason id={id} value={reason} onChange={setReason}>{cancel}{confirm}</PublicReason>}
      </NoteCard>
    </Popover>
  )
}
