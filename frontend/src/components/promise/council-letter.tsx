import { useState } from "react"
import { CopyIcon, MailIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { Glass } from "@/components/glass"
import { NoteCard } from "@/components/note-card"
import { CopyButton } from "@/components/site/copy-button"
import { Button, buttonVariants } from "@/components/ui/button"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { councilLetter, mailTo } from "@/lib/reuse"

/** Asks the council how a promise stands: a letter to change as one likes, and to send from one's own mail program. */
export function CouncilLetter({ row }: { row: WorkspaceRow }) {
  const meta = useMeta().data
  const theirs = meta?.council_letter ?? undefined
  const letter = councilLetter(row, theirs)
  // kept here and not in the card, so closing it loses nothing
  const [changed, setChanged] = useState<string>()
  const body = changed ?? letter.body
  return (
    <Popover>
      <PopoverTrigger render={<Button size="pill" className="@max-[27rem]:flex-1 @max-[27rem]:px-3" />}>
        <MailIcon strokeWidth={2.2} aria-hidden="true" />
        Ask the council
      </PopoverTrigger>
      <NoteCard sheet title="A letter to the council" text={<>It{theirs && meta?.language_name ? `’s in ${meta.language_name} and` : ""} quotes the exact page. Change anything you like.</>} side="top" className="w-[min(32rem,100vw-1.25rem)]">
        <textarea
          aria-label="Letter"
          placeholder="Your letter"
          lang={(theirs && meta?.language_code) || undefined}
          value={body}
          onChange={(e) => setChanged(e.target.value)}
          className="writing field-sizing-content min-h-55 resize-none font-source font-normal tracking-normal"
        />
        <div className="flex flex-wrap gap-2.5 narrow:*:flex-auto">
          <a href={mailTo({ subject: letter.subject, body })} className={buttonVariants({ variant: "glass", size: "pill" })}><Glass radius={24} /><MailIcon strokeWidth={2.2} aria-hidden="true" />Open in email</a>
          <CopyButton icon={CopyIcon} label="Copy letter" text={() => body} />
        </div>
      </NoteCard>
    </Popover>
  )
}
