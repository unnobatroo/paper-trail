import { useId, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { FlagIcon, LinkIcon, type LucideIcon } from "lucide-react"

import { NotSent, sendReaderMessage, type ReaderMessage } from "@/api/reader-messages"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Kind = ReaderMessage["kind"]

/** What the API takes. */
const LONGEST_NOTE = 500
const LONGEST_LINK = 2000

const FORMS: Record<Kind, { icon: LucideIcon; title: string; text: string; note: string }> = {
  source: { icon: LinkIcon, title: "Suggest a source", text: "Do you know a page that shows what happened? Send us the link.", note: "What does it show?" },
  problem: { icon: FlagIcon, title: "Something’s wrong", text: "Tell us what doesn’t fit, and we’ll check it.", note: "What’s wrong?" },
}

/** What to do when it wasn't taken. */
const REFUSED: Record<number, string> = {
  400: "Our check against spam didn’t work this time. Please send it again.",
  409: "We have a lot of messages to read right now. Please try again in a few days.",
  422: "We can’t use that. Check the link and what you wrote, then send it again.",
}

/** One short form to tell the reviewers something about a promise. What is typed stays when it is closed. */
export function ReaderMessage({ promiseId, kind }: { promiseId: number; kind: Kind }) {
  const { icon: Icon, title, text, note: question } = FORMS[kind]
  const id = useId()
  const [url, setUrl] = useState("")
  const [note, setNote] = useState("")
  const sending = useMutation({
    mutationFn: sendReaderMessage,
    // offline it fails and says so, instead of waiting for the connection without a word
    networkMode: "always",
    onSuccess: () => {
      setUrl("")
      setNote("")
    },
  })
  const sent = sending.isSuccess
  /** Once something is changed, the last error is no longer about it. */
  const edit = (change: () => void) => {
    if (sending.isError) sending.reset()
    change()
  }

  const link = (
    <Field>
      <FieldLabel htmlFor={`${id}-url`}>Link {kind === "problem" && <Optional />}</FieldLabel>
      <Input id={`${id}-url`} type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="A link that starts with https:// or http://" required={kind === "source"} maxLength={LONGEST_LINK} readOnly={sending.isPending} value={url} onChange={(e) => edit(() => setUrl(e.target.value))} />
    </Field>
  )
  const words = (
    <Field>
      <FieldLabel htmlFor={`${id}-note`}>{question} {kind === "source" && <Optional />}</FieldLabel>
      <Textarea id={`${id}-note`} required={kind === "problem"} maxLength={LONGEST_NOTE} readOnly={sending.isPending} value={note} onChange={(e) => edit(() => setNote(e.target.value.trimStart()))} />
    </Field>
  )

  return (
    <Dialog onOpenChangeComplete={(open) => !open && sent && sending.reset()}>
      <DialogTrigger render={<Button variant="ghost" size="lg" className="gap-1.5 px-2.5 font-[570]" />}>
        <Icon strokeWidth={2.2} aria-hidden="true" />
        {title}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{sent ? "Thank you." : title}</DialogTitle>
          <DialogDescription className="text-pretty">{sent ? "A person will read it. Nothing on the site changes until they have checked it." : text}</DialogDescription>
        </DialogHeader>
        {sent ? (
          // the form with the focus is gone, so this takes it
          <DialogClose render={<Button autoFocus size="pill" className="justify-self-start" />}>Close</DialogClose>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!sending.isPending) sending.mutate({ promise_id: promiseId, kind, url: url.trim() || null, note: note.trim() || null })
            }}
          >
            <FieldGroup>
              {kind === "source" ? <>{link}{words}</> : <>{words}{link}</>}
              <p className="text-sm text-muted-foreground">A person reads it, and nothing appears on the site by itself. Please leave out personal details.</p>
              {sending.isError && <p role="alert" className="text-destructive">{(sending.error instanceof NotSent && REFUSED[sending.error.status]) || "That didn’t go through. Check your connection and send it again."}</p>}
              <Button type="submit" size="pill" className="self-start" aria-disabled={sending.isPending}>{sending.isPending ? "Sending…" : "Send"}</Button>
            </FieldGroup>
          </form>
        )}
        <span role="status" className="sr-only">{sent && "Sent."}</span>
      </DialogContent>
    </Dialog>
  )
}

const Optional = () => <span className="font-normal text-muted-foreground">Optional</span>
