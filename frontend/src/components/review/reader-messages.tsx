import { useState } from "react"
import { CheckIcon, ExternalLinkIcon, FlagIcon, LinkIcon, MailIcon, RotateCwIcon, XIcon } from "lucide-react"
import { Link } from "react-router"
import { toast } from "sonner"

import { useMeta } from "@/api/hooks"
import { useDeleteReaderMessage, useReaderMessages } from "@/api/reader-messages"
import { SourceText } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { Notice } from "@/components/site/notice"
import { Button, buttonVariants } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { promisePath } from "@/lib/address"
import { longDay } from "@/lib/labels"
import { usePrefs } from "@/lib/prefs"
import { siteOf } from "@/lib/trail"
import { cn } from "@/lib/utils"

const KINDS = { source: { icon: LinkIcon, label: "A source" }, problem: { icon: FlagIcon, label: "Something’s wrong" } }

/** What readers sent about the promises, for whoever has the review key. Shown as they wrote it; nothing here gets onto the record by itself. */
export function ReaderMessages() {
  const { reviewKey } = usePrefs()
  const meta = useMeta()
  const on = meta.data?.reader_messages
  const { data: messages, isError, isLoading, isFetching, refetch } = useReaderMessages(reviewKey)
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
  // its room while they load, so that nothing beside it moves when it comes
  if (reviewKey && on !== false && !messages?.length && (isLoading || meta.isLoading)) {
    return <span aria-hidden="true" className={cn(buttonVariants({ variant: "secondary", size: "pill" }), "invisible")}><MailIcon />From readers <b className="text-sm font-[680] tabular-nums">0</b></span>
  }
  // when readers can't send any more, those still waiting are dealt with first
  if (!messages || (!on && !open && !messages.length)) return null
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="secondary" size="pill" />}>
        <MailIcon aria-hidden="true" />
        From readers <b className="text-sm font-[680] tabular-nums">{messages.length}</b>
      </SheetTrigger>
      <SheetContent showCloseButton={false} className="desk-ground gap-0 text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="gap-2 p-6 pr-20 narrow:pl-4.5">
          <SheetTitle><span className="section-title">From readers</span></SheetTitle>
          <SheetDescription className="text-base">Only people with the review key see this.{messages.length > 0 && " Nobody has checked it, the links included."}</SheetDescription>
        </SheetHeader>
        {messages.length === 0 && <Notice title="Nothing is waiting." thing="mug" className="my-auto"><p>What readers send shows up here.</p></Notice>}
        <ul className="grid min-h-0 content-start gap-4 overflow-y-auto px-6 pt-1 pb-8 narrow:px-4.5">
          {messages.map(({ id, kind, promise_id, promise_title, note, url, created_at }) => {
            const { icon: Icon, label } = KINDS[kind]
            return (
              <li key={id} className="grid justify-items-start gap-3 rounded-[4px] bg-card p-5 shadow-paper wrap-anywhere">
                <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <Chip><Icon aria-hidden="true" />{label}</Chip>
                  <time dateTime={created_at} className="text-sm text-muted-foreground">{longDay(created_at)}</time>
                </div>
                <h3 className="type-title">
                  {promise_id === null ? <SourceText>{promise_title}</SourceText> : <Link to={promisePath(promise_id)} className="hover:underline hover:decoration-2 hover:underline-offset-3"><SourceText>{promise_title}</SourceText></Link>}
                </h3>
                {note && <p className="text-[1.0625rem] whitespace-pre-wrap">{note}</p>}
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="group grid gap-0.5 text-sm">
                    <span className="flex items-center gap-1.5 font-[580] underline underline-offset-3 group-hover:decoration-2"><ExternalLinkIcon className="size-4 shrink-0" aria-hidden="true" />{siteOf(url)}</span>
                    <span className="text-muted-foreground">{url}</span>
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                )}
                <Button variant="secondary" className="mt-1 pointer-coarse:h-11" disabled={remove.isPending} focusableWhenDisabled onClick={() => remove.mutate(id, { onError: () => toast.error("We couldn’t delete it. Try again.") })}>
                  <CheckIcon aria-hidden="true" />
                  Done, delete it
                </Button>
              </li>
            )
          })}
        </ul>
        <SheetClose render={<Button variant="secondary" size="icon-lg" className="absolute top-5 right-6 narrow:right-4.5" />}>
          <XIcon aria-hidden="true" />
          <span className="sr-only">Close</span>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}
