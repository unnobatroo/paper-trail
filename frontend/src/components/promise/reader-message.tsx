import { useId, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { FlagIcon, LinkIcon, SendIcon, type LucideIcon } from "lucide-react"
import { motion } from "motion/react"

import { NotSent, sendReaderMessage, type ReaderMessage } from "@/api/reader-messages"
import { Caution } from "@/components/evidence-bits"
import { NoteCard } from "@/components/note-card"
import { Mascot } from "@/components/site/mascot"
import { Button } from "@/components/ui/button"
import { Popover, PopoverClose, PopoverTrigger } from "@/components/ui/popover"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { SLIDE } from "@/lib/motion"

type Kind = ReaderMessage["kind"]

/** What the API takes. */
const LONGEST_NOTE = 500
const LONGEST_LINK = 2000

const FORMS: Record<Kind, { icon: LucideIcon; title: string; text: string; note: string; example: string }> = {
  source: { icon: LinkIcon, title: "Suggest a source", text: "Send us a page that shows what happened.", note: "What does it show?", example: "The new trees are planted, with a photo." },
  problem: { icon: FlagIcon, title: "Something’s wrong", text: "Tell us, and we’ll check.", note: "What’s wrong?", example: "The link is about another street." },
}

const LABEL = "text-base font-semibold"

/** What to do when it wasn't taken. */
const REFUSED: Record<number, string> = {
  400: "The spam check failed. Please send it again.",
  409: "Too many messages right now. Please try again in a few days.",
  422: "Something isn’t right. Check the link and your text.",
}

/** One short form to tell the reviewers something about a promise. What is typed stays when it is closed. */
export function ReaderMessage({ promiseId, kind }: { promiseId: number; kind: Kind }) {
  const { icon: Icon, title, text, note: question, example } = FORMS[kind]
  const id = useId()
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

  const link = (
    <Field>
      <FieldLabel htmlFor={`${id}-url`} className={LABEL}>Link {kind === "problem" && <Optional />}</FieldLabel>
      <input id={`${id}-url`} type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://example.com/news" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="A link that starts with https:// or http://" required={kind === "source"} maxLength={LONGEST_LINK} readOnly={sending.isPending} value={url} onChange={(e) => edit(() => setUrl(e.target.value))} className="writing" />
    </Field>
  )
  const words = (
    <Field>
      <FieldLabel htmlFor={`${id}-note`} className={LABEL}>{question} {kind === "source" && <Optional />}</FieldLabel>
      <textarea id={`${id}-note`} placeholder={example} required={kind === "problem"} maxLength={LONGEST_NOTE} readOnly={sending.isPending} value={note} onChange={(e) => edit(() => setNote(e.target.value.trimStart()))} className="writing field-sizing-content min-h-19 resize-y supports-[field-sizing:content]:resize-none" />
    </Field>
  )

  return (
    <Popover onOpenChangeComplete={(open) => !open && sent && startOver()}>
      <PopoverTrigger render={<Button variant="glass" size="pill" className="gap-2 px-4.5 font-semibold" />}>
        <Icon strokeWidth={2.2} aria-hidden="true" />
        {title}
      </PopoverTrigger>
      <NoteCard sheet side="top" title={sent ? "Thank you." : title} text={sent ? "A person will check it." : text}>
        {sent ? (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={SLIDE} className="grid justify-items-center gap-5">
            <Mascot size={96} mood="wave" />
            {/* the form with the focus is gone, so this takes it */}
            <PopoverClose render={<Button autoFocus variant="glass" size="pill" />}>Back to the promise</PopoverClose>
          </motion.div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!sending.isPending) sending.mutate({ promise_id: promiseId, kind, url: url.trim() || null, note: note.trim() || null })
            }}
          >
            <FieldGroup>
              {kind === "source" ? <>{link}{words}</> : <>{words}{link}</>}
              <p className="text-pretty text-muted-foreground">Only reviewers see your note. Please leave out personal details.</p>
              <div ref={(row) => { if (sending.isError) row?.scrollIntoView?.({ block: "nearest" }) }} className="flex scroll-my-6 items-center gap-4 narrow:flex-col-reverse narrow:items-stretch narrow:gap-3">
                <Button type="submit" variant="glass" size="pill" aria-disabled={sending.isPending}><SendIcon aria-hidden="true" />{sending.isPending ? "Sending…" : "Send"}</Button>
                {sending.isError && <Caution role="alert">{(sending.error instanceof NotSent && REFUSED[sending.error.status]) || "Not sent. Check your connection and try again."}</Caution>}
              </div>
            </FieldGroup>
          </form>
        )}
        <span role="status" className="sr-only">{sent && "Sent."}</span>
      </NoteCard>
    </Popover>
  )
}

const Optional = () => <span className="font-normal text-muted-foreground">Optional</span>
