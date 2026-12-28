import { useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { FlagIcon, LinkIcon, SendIcon, type LucideIcon } from "lucide-react"
import { motion } from "motion/react"

import { NotSent, sendReaderMessage, type ReaderMessage } from "@/api/reader-messages"
import { Caution } from "@/components/evidence-bits"
import { NoteCard } from "@/components/note-card"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { SLIDE } from "@/lib/motion"

type Kind = ReaderMessage["kind"]

/** What the API takes. */
const LONGEST_NOTE = 500
const LONGEST_LINK = 2000

const FORMS: Record<Kind, { icon: LucideIcon; title: string; note: string }> = {
  source: { icon: LinkIcon, title: "Suggest a source", note: "What does it show?" },
  problem: { icon: FlagIcon, title: "Report a mistake", note: "What’s wrong?" },
}

/** What to do when it wasn't taken. */
const REFUSED: Record<number, string> = {
  400: "The spam check failed. Please send it again.",
  409: "Too many messages right now. Please try again in a few days.",
  422: "Something isn’t right. Check the link and your text.",
}

/** One short form to tell the reviewers something about a promise. What is typed stays when it is closed, and goes with Cancel. */
export function ReaderMessage({ promiseId, kind }: { promiseId: number; kind: Kind }) {
  const { icon: Icon, title, note: question } = FORMS[kind]
  const [url, setUrl] = useState("")
  const [note, setNote] = useState("")
  const sending = useMutation({
    mutationFn: sendReaderMessage,
    // offline it fails and says so, instead of waiting for the connection without a word
    networkMode: "always",
  })
  const sent = sending.isSuccess
  const startOver = () => {
    setUrl("")
    setNote("")
    sending.reset()
  }
  /** Once something is changed, the last error is no longer about it. */
  const edit = (change: () => void) => {
    if (sending.isError) sending.reset()
    change()
  }

  // the words in an empty field ask for what goes in it, and its name says the same
  const link = <input type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Link" placeholder={kind === "source" ? "Link to the page: https://…" : "Link (optional): https://…"} pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="A link that starts with https:// or http://" required={kind === "source"} maxLength={LONGEST_LINK} readOnly={sending.isPending} value={url} onChange={(e) => edit(() => setUrl(e.target.value))} className="writing-line" />
  const words = <textarea rows={1} aria-label={question} placeholder={kind === "source" ? `${question} (optional)` : question} required={kind === "problem"} maxLength={LONGEST_NOTE} readOnly={sending.isPending} value={note} onChange={(e) => edit(() => setNote(e.target.value.trimStart()))} className="writing-line" />

  return (
    <Popover onOpenChangeComplete={(open) => !open && sent && startOver()}>
      <PopoverTrigger render={<Button variant="glass" size="pill" className="gap-2 px-4.5 font-semibold" />}>
        <Icon strokeWidth={2.2} aria-hidden="true" />
        {title}
      </PopoverTrigger>
      <NoteCard cancels side="top" headline={sent} title={sent ? "Thank you." : title} text={sent && "A person will check it."}>
        {sent ? (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={SLIDE} className="grid justify-items-start">
            {/* the form with the focus is gone, so this takes it */}
            <PopoverClose render={<Button autoFocus variant="ink" size="pill" />}>Close</PopoverClose>
          </motion.div>
        ) : (
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              if (!sending.isPending) sending.mutate({ promise_id: promiseId, kind, url: url.trim() || null, note: note.trim() || null })
            }}
          >
            {kind === "source" ? <>{link}{words}</> : <>{words}{link}</>}
            {sending.isError && <Caution role="alert">{(sending.error instanceof NotSent && REFUSED[sending.error.status]) || "Not sent. Check your connection and try again."}</Caution>}
            <div className="flex items-center justify-end gap-2 narrow:flex-wrap">
              <p className="mr-auto text-sm text-pretty narrow:w-full text-muted-foreground">Only reviewers see it. Please leave out personal details.</p>
              {/* what is on its way can't be called back: then it only closes */}
              <PopoverClose render={<Button variant="ghost" size="lg" />} onClick={() => !sending.isPending && startOver()}>Cancel</PopoverClose>
              <Button type="submit" variant="ink" size="lg" aria-disabled={sending.isPending}><SendIcon aria-hidden="true" />{sending.isPending ? "Sending…" : "Send"}</Button>
            </div>
          </form>
        )}
        <span role="status" className="sr-only">{sent && "Sent."}</span>
      </NoteCard>
    </Popover>
  )
}
