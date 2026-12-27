import { useState } from "react"
import { CopyIcon, MailIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { CopyButton } from "@/components/site/copy-button"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useOutOfButton } from "@/hooks/use-out-of-button"
import { councilLetter, mailTo } from "@/lib/reuse"
import { cn } from "@/lib/utils"

/** Asks the council how a promise stands: a letter to change as one likes, and to send from one's own mail program. */
export function CouncilLetter({ row }: { row: WorkspaceRow }) {
  const meta = useMeta().data
  const theirs = meta?.council_letter ?? undefined
  const letter = councilLetter(row, theirs)
  // kept here and not in the dialog, so closing it loses nothing
  const [changed, setChanged] = useState<string>()
  const out = useOutOfButton()
  const body = changed ?? letter.body
  return (
    <Dialog>
      <DialogTrigger {...out.trigger} render={<Button size="pill" className="@max-[27rem]:flex-1 @max-[27rem]:px-3" />}>
        <MailIcon strokeWidth={2.2} aria-hidden="true" />
        Ask the council
      </DialogTrigger>
      <DialogContent clipAt={28} {...out.content} className={cn(out.content.className, "w-[min(37.5rem,100vw-1.75rem)]")}>
        <DialogHeader>
          <DialogTitle>A letter to the council</DialogTitle>
          <DialogDescription>It{theirs && meta?.language_name ? `’s in ${meta.language_name} and` : ""} quotes the exact page. Change anything you like.</DialogDescription>
        </DialogHeader>
        <textarea
          aria-label="Letter"
          placeholder="Your letter"
          lang={(theirs && meta?.language_code) || undefined}
          value={body}
          onChange={(e) => setChanged(e.target.value)}
          className="writing field-sizing-content min-h-55 resize-none font-source font-normal tracking-normal"
        />
        <div className="flex flex-wrap gap-2.5 narrow:*:flex-auto">
          <a href={mailTo({ subject: letter.subject, body })} className={buttonVariants({ size: "pill" })}><MailIcon strokeWidth={2.2} aria-hidden="true" />Open in email</a>
          <CopyButton icon={CopyIcon} label="Copy letter" text={() => body} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
