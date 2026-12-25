import { useState } from "react"
import { CheckIcon, MailIcon, RotateCwIcon } from "lucide-react"
import { Link } from "react-router"
import { toast } from "sonner"

import { useMeta } from "@/api/hooks"
import { useDeleteReaderMessage, useReaderMessages } from "@/api/reader-messages"
import { SourceText } from "@/components/bilingual"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { promisePath } from "@/lib/address"
import { longDay } from "@/lib/labels"
import { usePrefs } from "@/lib/prefs"

const KIND = { source: "A source", problem: "Something’s wrong" }

/** What readers sent about the promises, for whoever has the review key. Shown as they wrote it; nothing here gets onto the record by itself. */
export function ReaderMessages() {
  const { reviewKey } = usePrefs()
  const on = useMeta().data?.reader_messages
  const { data: messages, isError, isFetching, refetch } = useReaderMessages(reviewKey)
  const remove = useDeleteReaderMessage()
  const [open, setOpen] = useState(false)
  if (on && isError && !messages) {
    return (
      <Button variant="secondary" size="pill" disabled={isFetching} focusableWhenDisabled onClick={() => void refetch()}>
        <RotateCwIcon aria-hidden="true" />
        From readers: try again
      </Button>
    )
  }
  // when readers can't send any more, those still waiting are dealt with first
  if (!messages || (!on && !open && !messages.length)) return null
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="secondary" size="pill" />}>
        <MailIcon aria-hidden="true" />
        From readers <b className="text-sm font-[680] tabular-nums">{messages.length}</b>
      </SheetTrigger>
      <SheetContent className="gap-0 text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="p-5 pr-14">
          <SheetTitle className="text-xl font-[640]">From readers</SheetTitle>
          <SheetDescription>{messages.length ? "Only you can see these. Nobody has checked them, the links included." : "Nothing is waiting for you."}</SheetDescription>
        </SheetHeader>
        <ul className="grid min-h-0 content-start gap-3 overflow-y-auto px-5 pt-1 pb-5">
          {messages.map(({ id, kind, promise_id, promise_title, note, url, created_at }) => (
            <li key={id} className="layer-card grid gap-2.5 p-4.5 wrap-anywhere">
              <p className="flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground"><b className="font-[640] text-foreground">{KIND[kind]}</b><time dateTime={created_at}>{longDay(created_at)}</time></p>
              <h3 className="font-[600]">
                {promise_id === null ? <SourceText>{promise_title}</SourceText> : <Link to={promisePath(promise_id)} className="underline underline-offset-3 hover:decoration-2"><SourceText>{promise_title}</SourceText></Link>}
              </h3>
              {note && <p className="whitespace-pre-wrap">{note}</p>}
              {url && <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm underline underline-offset-3 hover:decoration-2">{url}<span className="sr-only"> (opens in a new tab)</span></a>}
              <Button variant="outline" className="justify-self-start pointer-coarse:h-11" disabled={remove.isPending} focusableWhenDisabled onClick={() => remove.mutate(id, { onError: () => toast.error("We couldn’t delete it. Try again.") })}>
                <CheckIcon aria-hidden="true" />
                Done, delete it
              </Button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  )
}
