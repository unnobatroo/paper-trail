import { useState } from "react"
import { CopyIcon, MailIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { CopyButton } from "@/components/site/copy-button"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { councilLetter, mailTo } from "@/lib/reuse"

/** Asks the council how a promise stands: a letter to change as one likes, and to send from one's own mail program. */
export function CouncilLetter({ row }: { row: WorkspaceRow }) {
  const meta = useMeta().data
  const theirs = meta?.council_letter ?? undefined
  const letter = councilLetter(row, theirs)
  // kept here and not in the dialog, so closing it loses nothing
  const [changed, setChanged] = useState<string>()
  const body = changed ?? letter.body
  return (
    <Dialog>
      <DialogTrigger render={<Button size="pill" className="narrow:basis-full" />}>
        <MailIcon strokeWidth={2.2} aria-hidden="true" />
        Ask the council about it
      </DialogTrigger>
      <DialogContent className="w-[min(37.5rem,100vw-1.75rem)]">
        <DialogHeader>
          <DialogTitle>A letter to the council</DialogTitle>
          <DialogDescription>It{theirs && meta?.language_name ? `’s in ${meta.language_name} and` : ""} quotes the exact page. Change anything you like.</DialogDescription>
        </DialogHeader>
        <textarea
          aria-label="Letter"
          lang={(theirs && meta?.language_code) || undefined}
          value={body}
          onChange={(e) => setChanged(e.target.value)}
          className="field-sizing-content min-h-55 w-full resize-none rounded-[0.625rem] bg-background px-4.5 py-4 font-source text-lg leading-normal font-normal tracking-normal outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring"
        />
        <div className="flex flex-wrap gap-2.5 narrow:*:flex-auto">
          <a href={mailTo({ subject: letter.subject, body })} className={buttonVariants({ size: "pill" })}><MailIcon strokeWidth={2.2} aria-hidden="true" />Open in email</a>
          <CopyButton icon={CopyIcon} label="Copy letter" text={() => body} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
