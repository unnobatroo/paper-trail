import { useState } from "react"
import { BookOpenIcon, CheckIcon, ExternalLinkIcon, FlagIcon, HighlighterIcon, LinkIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { Radio } from "@base-ui/react/radio"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"

import type { Schemas, WorkspaceRow } from "@/api/client"
import { NotSent, useAddLink, useDeleteReaderMessage, useReadLink } from "@/api/reader-messages"
import { SourceText } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { Caution } from "@/components/evidence-bits"
import { SourceClipping } from "@/components/promise/source-clipping"
import { ActionCard } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { Half, HalfName, HalfTitle } from "@/components/review/half"
import { PromiseHalf } from "@/components/review/promise-half"
import { RelationshipChoice, RelationshipHelp } from "@/components/review/relationship-choice"
import { Notice } from "@/components/site/notice"
import { Explained, InfoTip } from "@/components/tips"
import { Button, buttonVariants } from "@/components/ui/button"
import { RadioGroup } from "@/components/ui/radio-group"
import { REVIEW, promisePath } from "@/lib/address"
import { RELATIONSHIPS, longDay, readableQuote, type Relationship } from "@/lib/labels"
import { rowQuote, shown } from "@/lib/rows"
import { inDateOrder, siteOf } from "@/lib/trail"
import { cn } from "@/lib/utils"
import { answered, type VerdictStamp } from "@/lib/verdict-stamp"

export const KINDS = { source: { icon: LinkIcon, label: "Suggests a source" }, problem: { icon: FlagIcon, label: "Something’s wrong" } }

/** How many passages come at a time. */
const A_FEW = 5
/** A page about something else is no source: its message is deleted. */
const SHOWS_SOMETHING = RELATIONSHIPS.filter((r) => r !== "probably_unrelated")

type Message = Schemas["ReaderMessageView"]

type Props = {
  message: Message
  /** The promise it is about, once the record is there. */
  row?: WorkspaceRow
  documents: Record<string, string>
  /** It is dealt with: with a stamp when it became a source. */
  onDone: (stamp: VerdictStamp | null) => void
}

/**
 * One message on the desk: the promise it is about beside what the reader sent. The page behind its link is
 * read here, the passage marked on it, and how the two relate is said under both, as with any other source.
 */
export function ReaderDesk({ message, row, documents, onDone }: Props) {
  const { id, kind, promise_id, promise_title, note, url, created_at } = message
  const navigate = useNavigate()
  const read = useReadLink()
  const add = useAddLink()
  const remove = useDeleteReaderMessage()
  const [passage, setPassage] = useState<number | null>(null)
  const [relationship, setRelationship] = useState<Relationship | null>(null)
  const page = read.data
  const picking = page && !page.already
  const busy = read.isPending || add.isPending || remove.isPending
  const missing = [passage === null && "mark a passage", relationship === null && "say how it relates"].filter(Boolean).join(" and ")
  const mention = row && shown(row, row.trail[0]?.commitment.candidate_id ?? undefined)
  const onRecord = row?.trail.flatMap((t) => inDateOrder(t).counted) ?? []
  const { icon: Kind, label } = KINDS[kind]

  const readPage = () => {
    add.reset()
    setPassage(null)
    setRelationship(null)
    read.mutate(id)
  }
  const addSource = () =>
    add.mutate({ id, passage: page!.passages[passage!], relationship: relationship! }, {
      onSuccess: () => {
        onDone(answered(relationship!))
        toast.success("Added as a source.", { action: { label: "Open the promise", onClick: () => void navigate(promisePath(promise_id!)) } })
      },
    })

  const done = (
    <Button size="lg" variant="secondary" disabled={busy} focusableWhenDisabled onClick={() => remove.mutate(id, { onSuccess: () => onDone(null), onError: () => toast.error("We couldn’t delete it. Try again.") })}>
      {picking ? <Trash2Icon aria-hidden="true" /> : <CheckIcon strokeWidth={2.4} aria-hidden="true" />}
      {picking ? "Delete it" : "Done, delete it"}
    </Button>
  )

  return (
    <Desk
      action={picking ? (
        <ActionCard
          aria-label="Decision"
          question={
            <>
              <span className="flex items-center gap-1">
                <h2 id="desk-question" className="font-[600]">How does it relate?</h2>
                <InfoTip about="What each answer means"><RelationshipHelp /></InfoTip>
              </span>
              <span id="desk-next">{missing ? `First ${missing}.` : "It will be public right away."}</span>
              {add.isError && (add.error instanceof NotSent && add.error.status === 409
                ? <Caution role="alert"><span>Someone added this page in the meantime. <Link to={promisePath(promise_id!)} className="underline underline-offset-3">Open the promise</Link></span></Caution>
                : <Caution role="alert">{said(add.error)}</Caution>)}
            </>
          }
          buttons={
            <>
              <Button size="lg" disabled={!!missing || busy} focusableWhenDisabled aria-describedby="desk-next" onClick={addSource}>
                <PlusIcon strokeWidth={2.6} aria-hidden="true" />
                {add.isPending ? "Adding…" : "Add source"}
              </Button>
              {done}
            </>
          }
        >
          <RelationshipChoice value={relationship} onChange={setRelationship} answers={SHOWS_SOMETHING} labelledBy="desk-question" disabled={busy} />
        </ActionCard>
      ) : (
        <ActionCard
          aria-label="Decision"
          buttons={
            <>
              {page?.already && promise_id !== null
                ? <Link to={page.already.review_status === "unreviewed" ? `${REVIEW}?${new URLSearchParams({ stage: "review", match: String(page.already.link_id) })}` : promisePath(promise_id)} className={buttonVariants({ size: "lg" })}>{page.already.review_status === "unreviewed" ? "Judge it" : "Open the promise"}</Link>
                : url && promise_id !== null
                  ? <Button size="lg" disabled={busy} focusableWhenDisabled onClick={readPage}><BookOpenIcon aria-hidden="true" />{read.isPending ? "Reading…" : read.isError ? "Try again" : "Read this page"}</Button>
                  : promise_id !== null && <Link to={promisePath(promise_id)} className={buttonVariants({ size: "lg" })}>Open the promise</Link>}
              {done}
            </>
          }
          question={read.isPending && <span role="status">This can take up to 20 seconds.</span>}
        />
      )}
    >
      {row && mention
        ? <PromiseHalf row={row} mention={mention} pdfUrl={documents[String(mention.document_id)]} quote={rowQuote(row, mention)} pictured />
        : <Half side="left" labelledBy="desk-promise"><HalfName id="desk-promise">The promise</HalfName><HalfTitle takesFocus><SourceText>{promise_title}</SourceText></HalfTitle></Half>}

      <Half side="right" stamped labelledBy="desk-source" bar={url ? { title: siteOf(page?.url ?? url), href: page?.url ?? url } : undefined}>
        {/* their own words, on their own paper: nobody has checked them */}
        <figure className="light grid shrink-0 -rotate-[0.6deg] justify-items-start gap-1.5 rounded-[2px_2px_16px_2px/2px_2px_5px_2px] note-paper px-4.5 pt-3.5 pb-4 [--note:var(--amber-4)]">
          <figcaption id="desk-source" className="flex w-full flex-wrap items-center gap-x-1.75 text-sm font-[620]">
            <Kind className="size-4" strokeWidth={2.2} aria-hidden="true" />{label}
            <time dateTime={created_at} className="ml-auto font-normal">{longDay(created_at)}</time>
          </figcaption>
          {note && <blockquote className="font-hand text-[1.1875rem] leading-snug whitespace-pre-wrap wrap-anywhere">{note}</blockquote>}
        </figure>

        {url && !page && (
          <div className="grid gap-3 pt-1">
            {read.isError && <Caution role="alert">{said(read.error)}</Caution>}
            {read.isPending ? <Reading /> : (
              <p className="flex gap-2 text-muted-foreground wrap-anywhere"><ExternalLinkIcon className="mt-0.75 size-4 shrink-0" aria-hidden="true" />{url}</p>
            )}
          </div>
        )}
        {row && !page && !read.isPending && (
          onRecord.length > 0 ? (
            <div className="grid gap-3 border-t pt-4">
              <h3 className="text-sm font-[600] text-muted-foreground">What the site shows for this promise now</h3>
              {onRecord.map((source) => <SourceClipping key={source.linkId} source={source} />)}
            </div>
          ) : <Notice title="No sources yet." thing="glass" className="my-auto"><p>The site shows none for this promise.</p></Notice>
        )}
        {page && (
          <>
            <div ref={toTop} className="grid justify-items-start gap-2 scroll-mt-4 pt-1">
              <HalfTitle><SourceText>{page.title}</SourceText></HalfTitle>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                {page.published_on && <time dateTime={page.published_on}>{longDay(page.published_on)}</time>}
                {!page.official && <Explained about="Not an official site" info="The search only looks at official sites. Check who wrote this before you add it."><Chip>Not an official site</Chip></Explained>}
              </div>
            </div>
            {page.already
              ? <p>{page.already.review_status === "unreviewed" ? "The search found this page too. It’s waiting to be judged." : page.already.is_source ? "This page is already a source for this promise." : "Someone checked this page for this promise before and turned it down."}</p>
              : <Passages page={page} value={passage} onChange={setPassage} disabled={busy} />}
          </>
        )}
      </Half>
    </Desk>
  )
}

/** The page's own words, a passage at a time. The one that shows something is marked, as with a pen. */
function Passages({ page, value, onChange, disabled }: { page: Schemas["ReaderLinkView"]; value: number | null; onChange: (i: number) => void; disabled: boolean }) {
  const [count, setCount] = useState(A_FEW)
  return (
    <>
      <p id="desk-passages" className="flex items-center gap-1.75 text-sm font-[600] text-muted-foreground"><HighlighterIcon className="size-4" aria-hidden="true" />Mark the passage that shows something</p>
      <RadioGroup aria-labelledby="desk-passages" value={value} onValueChange={(v) => onChange(v as number)} disabled={disabled} className="-mx-3 w-auto gap-0.5">
        {page.passages.slice(0, count).map((text, i) => (
          <Radio.Root key={i} value={i} className="group/passage cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-soft data-checked:bg-transparent focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring">
            {/* a long one opens when it is marked */}
            <span className={cn("type-source block text-[1.125rem]", value !== i && "line-clamp-4")}>
              <SourceText className="bg-[linear-gradient(var(--mark),var(--mark))] bg-[length:0%_100%] bg-no-repeat py-[0.08em] transition-[background-size] duration-500 ease-settle group-data-checked/passage:bg-[length:100%_100%] group-data-checked/passage:text-ink">{readableQuote(text)}</SourceText>
            </span>
          </Radio.Root>
        ))}
      </RadioGroup>
      {count < page.passages.length && <Button variant="secondary" className="self-start" onClick={() => setCount(count + A_FEW)}>Show more</Button>}
    </>
  )
}

/** On a phone the page comes in below the promise: it is what to look at now. */
const toTop = (element: HTMLElement | null) => { if (element && matchMedia("(width <= 56.25rem)").matches) element.scrollIntoView({ block: "start" }) }

/** Lines of a page that isn't there yet, with the marker running along one of them. */
function Reading() {
  return (
    <div aria-hidden="true" className="grid gap-3.5 pt-1 *:h-3 *:rounded-full *:bg-soft">
      <i className="w-4/5" /><i /><i className="origin-left animate-stroke bg-mark!" /><i /><i className="w-3/5" />
    </div>
  )
}

/** The API says what is wrong with a page; without its answer it was the way there. */
const said = (error: Error) => (error instanceof TypeError ? "We couldn’t reach the server. Check your connection and try again." : error.message)
