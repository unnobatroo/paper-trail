import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { BookOpenIcon, CheckIcon, HighlighterIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { flushSync } from "react-dom"
import { Radio } from "@base-ui/react/radio"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"

import type { Schemas, WorkspaceRow } from "@/api/client"
import { NotSent, useAddLink, useDealing, useDeleteReaderMessage, useReadLink } from "@/api/reader-messages"
import { SourceText } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { Caution } from "@/components/evidence-bits"
import { SourceList } from "@/components/promise/source-list"
import { ActionCard } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { Half, HalfName, HalfTitle } from "@/components/review/half"
import { PromiseHalf } from "@/components/review/promise-half"
import { ReaderLink } from "@/components/review/reader-link"
import { RelationshipChoice, RelationshipHelp } from "@/components/review/relationship-choice"
import { Notice } from "@/components/site/notice"
import { Explained, InfoTip } from "@/components/tips"
import { PaperClip } from "@/components/site/paper-clip"
import { Button, buttonVariants } from "@/components/ui/button"
import { RadioGroup } from "@/components/ui/radio-group"
import { useIsMobile } from "@/hooks/use-mobile"
import { REVIEW, promisePath } from "@/lib/address"
import { RELATIONSHIPS, counted, longDay, readableQuote, type Relationship } from "@/lib/labels"
import { MESSAGE_KINDS } from "@/lib/message-kinds"
import { rowQuote, shown } from "@/lib/rows"
import { inDateOrder, siteOf } from "@/lib/trail"
import { cn } from "@/lib/utils"
import { answered, type VerdictStamp } from "@/lib/verdict-stamp"

/** How many passages come at a time. */
const A_FEW = 5
/** A page about something else is no source: its message is deleted. */
const SHOWS_SOMETHING = RELATIONSHIPS.filter((r) => r !== "probably_unrelated")

type Page = Schemas["ReaderLinkView"]

type Props = {
  message: Schemas["ReaderMessageView"]
  /** The promise it is about, unless that is no longer on the site. */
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
  const isMobile = useIsMobile()
  const read = useReadLink(id)
  const add = useAddLink(id)
  const remove = useDeleteReaderMessage(id)
  const { busy, adding } = useDealing(id)
  const [passage, setPassage] = useState<number | null>(null)
  const [relationship, setRelationship] = useState<Relationship | null>(null)
  // after a failed read the page before it is still in read.data
  const page = read.isFetching || read.isError ? undefined : read.data
  const known = page?.already
  const picking = !!page && !known
  const missing = [passage === null && "mark a passage", relationship === null && "say how it relates"].filter(Boolean).join(" and ")
  const mention = row && shown(row, row.trail[0]?.commitment.candidate_id ?? undefined)
  const onRecord = row?.trail.flatMap((t) => inDateOrder(t).counted) ?? []
  const { icon: Kind, label, color } = MESSAGE_KINDS[kind]

  const article = useRef<HTMLDivElement>(null)
  const asked = useRef(false)
  // the button that asked for the page went away with it: on to the page, unless the reviewer is elsewhere by now
  useLayoutEffect(() => {
    if (!page || !asked.current) return
    asked.current = false
    if (document.activeElement && document.activeElement !== document.body) return
    article.current?.focus({ preventScroll: true })
    // beside the promise the note stays in sight; under it the page is what to look at now
    const passages = !isMobile && article.current?.parentElement?.querySelector("[role=radiogroup] > *")
    if (passages) passages.scrollIntoView?.({ block: "nearest" })
    else article.current?.scrollIntoView?.({ block: "start" })
  }, [page, isMobile])

  const readPage = () => {
    asked.current = true
    add.reset()
    setPassage(null)
    setRelationship(null)
    void read.refetch()
  }

  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  // not callbacks of mutate: those are dropped when the reviewer moves on before the answer
  const addSource = () => {
    if (!page || passage === null || !relationship) return
    add.mutateAsync({ passage: page.passages[passage], relationship }).then(
      () => {
        toast.success("Added as a source.", { action: { label: "Open the promise", onClick: () => void navigate(promisePath(promise_id!)) } })
        onDone(answered(relationship))
      },
      (error: Error) => {
        if (!here.current) toast.error(`“${promise_title}”: the source wasn’t added. ${said(error)}`)
      },
    )
  }
  const deleteIt = () => {
    remove.mutateAsync().then(() => onDone(null), () => {}) // a failure is reported in one place
  }

  const done = (
    <Button size="lg" variant="secondary" disabled={busy} focusableWhenDisabled onClick={deleteIt}>
      {picking ? <Trash2Icon aria-hidden="true" /> : <CheckIcon strokeWidth={2.4} aria-hidden="true" />}
      {picking ? "Delete it" : "Done, delete it"}
    </Button>
  )
  const openPromise = promise_id !== null && <Link to={promisePath(promise_id)} className={buttonVariants({ size: "lg" })}>Open the promise</Link>

  // while there is nothing to decide yet, what to do with the message: beside it, or within reach of the thumb
  const steps = (
    <>
      {known?.review_status === "unreviewed"
        ? <Link to={`${REVIEW}?${new URLSearchParams({ stage: "review", match: String(known.link_id) })}`} className={buttonVariants({ size: "lg" })}>Judge it</Link>
        : url && promise_id !== null && !known
          ? (
            <Button size="lg" disabled={read.isFetching || busy} focusableWhenDisabled onClick={readPage}>
              <BookOpenIcon aria-hidden="true" />
              {read.isFetching ? "Reading…" : read.isError ? "Try again" : "Read this page"}
            </Button>
          )
          : openPromise}
      {done}
    </>
  )
  const about = read.isFetching && <span>This can take up to 20 seconds.</span>
  const beside = !picking && !isMobile && (
    <div role="group" aria-label="What to do with it" className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-2 py-1 text-sm text-muted-foreground">{steps}{about}</div>
  )

  return (
    <Desk
      page={mention && { candidateId: mention.id!, page: mention.source_page, pdfUrl: documents[String(mention.document_id)], topic: row.topic }}
      action={picking ? (
        <ActionCard
          aria-label="Decision"
          question={
            <>
              <span className="flex items-center gap-1">
                <h2 id="desk-question" className="font-semibold">How does it relate?</h2>
                <InfoTip about="What each answer means"><RelationshipHelp /></InfoTip>
              </span>
              <span id="desk-next">{missing ? `First ${missing}.` : "It will be public right away."}</span>
              {add.isError && <NotAdded error={add.error} promiseId={promise_id!} onReadAgain={readPage} />}
            </>
          }
          buttons={
            <>
              <Button size="lg" disabled={!!missing || busy} focusableWhenDisabled aria-describedby="desk-next" onClick={addSource}>
                <PlusIcon strokeWidth={2.6} aria-hidden="true" />
                {adding ? "Adding…" : "Add source"}
              </Button>
              {done}
            </>
          }
        >
          <RelationshipChoice value={relationship} onChange={setRelationship} answers={SHOWS_SOMETHING} labelledBy="desk-question" disabled={busy} />
        </ActionCard>
      ) : isMobile && <ActionCard aria-label="Decision" buttons={steps} question={about} />}
    >
      {row && mention
        ? <PromiseHalf row={row} mention={mention} pdfUrl={documents[String(mention.document_id)]} quote={rowQuote(row, mention)} />
        : (
          <Half labelledBy="desk-promise">
            <HalfName id="desk-promise">The promise</HalfName>
            <HalfTitle takesFocus><SourceText>{promise_title}</SourceText></HalfTitle>
            {promise_id === null && <p>This promise is no longer on the site.</p>}
          </Half>
        )}

      <Half
        stamped
        labelledBy="desk-source"
        bar={page && { title: siteOf(page.url), href: page.url }}
        // their own words, on their own paper: nobody has checked them
        head={(
          <figure style={{ "--note": color } as CSSProperties} className="light relative grid shrink-0 compact:mt-7 grid-cols-[minmax(0,1fr)] -rotate-[0.6deg] justify-items-start gap-2 rounded-[2px_2px_16px_2px/2px_2px_5px_2px] note-paper px-4.5 pt-3.5 pb-4">
            {/* between its name and its date */}
            <PaperClip className="left-1/2" />
            <figcaption id="desk-source" className="flex w-full flex-wrap items-center gap-x-1.75 text-sm font-semibold">
              <Kind className="size-4" strokeWidth={2.2} aria-hidden="true" />{label}
              <time dateTime={created_at} className="ml-auto font-normal">{longDay(created_at)}</time>
            </figcaption>
            {note && <blockquote tabIndex={0} className="max-h-32 w-full overflow-y-auto compact:max-h-none font-hand text-xl leading-snug whitespace-pre-wrap wrap-anywhere">{note}</blockquote>}
            {/* the link is theirs too, and so is what is wrong with it */}
            {url && !page && (
              <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1">
                <ReaderLink url={url} />
                {read.isError && <Caution role="alert" className="text-sm">{said(read.error)}</Caution>}
              </div>
            )}
          </figure>
        )}
      >
        <p role="status" className="sr-only">
          {read.isFetching ? "Reading the page. This can take up to 20 seconds." : known ? "This page is already known." : page && `The page is open. ${counted(page.passages.length, "passage")} to pick from.`}
        </p>
        {!page && beside}
        {read.isFetching && <Reading />}
        {row && !page && !read.isFetching && (
          onRecord.length > 0 ? (
            <section aria-labelledby="desk-on-site" className="shrink-0 pt-3">
              <h3 id="desk-on-site" className="type-head">On the site now</h3>
              <div className="mt-3"><SourceList sources={onRecord} contractSaid={row.contract_changed} /></div>
            </section>
          ) : <Notice title="No sources yet." />
        )}
        {page && (
          <>
            <div ref={article} tabIndex={-1} className="grid shrink-0 scroll-mt-4 justify-items-start gap-2 pt-1 outline-none">
              <HalfTitle><SourceText className="wrap-anywhere">{page.title}</SourceText></HalfTitle>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                {page.published_on && <time dateTime={page.published_on}>{longDay(page.published_on)}</time>}
                {!page.official && <Explained about="Not an official site" info="Check who wrote this before you add it."><Chip>Not an official site</Chip></Explained>}
              </div>
            </div>
            {known
              ? <><p>{known.review_status === "unreviewed" ? "Already found, waiting to be judged." : known.is_source ? "Already a source for this promise." : "Already checked for this promise and turned down."}</p>{beside}</>
              : <Passages page={page} value={passage} onChange={setPassage} disabled={busy} />}
          </>
        )}
      </Half>
    </Desk>
  )
}

/** The page's own words, a passage at a time. The one that shows something is marked, as with a pen. */
function Passages({ page, value, onChange, disabled }: { page: Page; value: number | null; onChange: (i: number) => void; disabled: boolean }) {
  const [count, setCount] = useState(A_FEW)
  const list = useRef<HTMLDivElement>(null)
  return (
    <>
      <p id="desk-passages" className="sticky top-0 z-1 -mx-6.5 flex shrink-0 items-center gap-1.75 bg-card px-6.5 py-1.5 text-sm font-semibold text-muted-foreground compact:-mx-4.5 compact:px-4.5"><HighlighterIcon className="size-4 shrink-0" aria-hidden="true" />Mark what shows it</p>
      <RadioGroup ref={list} aria-labelledby="desk-passages" value={value} onValueChange={(v) => onChange(v as number)} disabled={disabled} className="-mx-3 w-auto shrink-0 gap-0.5">
        {page.passages.slice(0, count).map((text, i) => (
          <Radio.Root key={i} value={i} className="group/passage cursor-pointer scroll-mt-10 rounded-lg px-3 py-2 text-left hover:bg-soft focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring data-checked:bg-transparent data-disabled:cursor-default forced-colors:data-checked:outline-2">
            {/* a long one opens when it is marked */}
            <span className={cn("type-source block text-lg wrap-anywhere", value !== i && "line-clamp-4")}>
              <SourceText className="bg-[linear-gradient(var(--mark),var(--mark))] bg-[length:0%_100%] bg-no-repeat py-[0.08em] transition-[background-size,color] duration-500 ease-settle group-data-checked/passage:bg-[length:100%_100%] group-data-checked/passage:text-ink">{readableQuote(text)}</SourceText>
            </span>
          </Radio.Root>
        ))}
      </RadioGroup>
      {count < page.passages.length ? (
        <Button
          variant="secondary"
          className="shrink-0 self-start pointer-coarse:h-11"
          onClick={() => {
            // the button goes away with the last ones: on to the first of the new ones, before the sheet takes the focus
            flushSync(() => setCount(count + A_FEW))
            list.current?.querySelectorAll<HTMLElement>("[role=radio]")[count]?.focus()
          }}
        >
          Show more
        </Button>
      ) : page.passage_count > page.passages.length && (
        <p className="text-sm text-muted-foreground">The {page.passages.length} likeliest of {page.passage_count} passages. The rest is behind the link.</p>
      )}
    </>
  )
}

/** Why the page didn't become a source, and what to do about it. */
function NotAdded({ error, promiseId, onReadAgain }: { error: Error; promiseId: number; onReadAgain: () => void }) {
  const status = error instanceof NotSent ? error.status : undefined
  return (
    <Caution role="alert">
      <span>
        {status === 409 ? "Someone already added this page." : said(error)}{" "}
        {status === 409 && <Link to={promisePath(promiseId)} className="underline underline-offset-3">Open the promise</Link>}
        {status === 422 && <button type="button" className="underline underline-offset-3" onClick={onReadAgain}>Read it again</button>}
      </span>
    </Caution>
  )
}

/** Lines of a page that isn't there yet, with the marker running along one of them. */
function Reading() {
  return (
    <div aria-hidden="true" className="grid shrink-0 gap-3.5 pt-3 *:h-3 *:rounded-full *:bg-soft">
      <i className="w-4/5" /><i /><i className="origin-left animate-stroke bg-mark!" /><i /><i className="w-3/5" />
    </div>
  )
}

/** The API says what is wrong with a page; without its answer it was the way there. */
const said = (error: Error) =>
  error instanceof TypeError ? "Can’t reach the server. Check your connection."
    : error instanceof NotSent && error.status === 404 ? "Someone already dealt with this message."
      : error.message
