import { useId, useRef, useState, type ReactNode } from "react"
import { BookOpenIcon, Loader2Icon, PlusIcon } from "lucide-react"
import { motion } from "motion/react"
import { Link } from "react-router"

import type { Schemas } from "@/api/client"
import { NotSent, useAddLink, useReadLink } from "@/api/reader-messages"
import { SourceText } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { Caution } from "@/components/evidence-bits"
import { RelationshipChoice, RelationshipHelp } from "@/components/review/relationship-choice"
import { Explained, InfoTip } from "@/components/tips"
import { Button, buttonVariants } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { REVIEW, promisePath } from "@/lib/address"
import { RELATIONSHIPS, counted, longDay, readableQuote, type Relationship } from "@/lib/labels"
import { SLIDE } from "@/lib/motion"
import { siteOf } from "@/lib/trail"
import { cn } from "@/lib/utils"

/** How many passages come at a time. */
const A_FEW = 4
/** A page about something else is no source: its message is deleted. */
const SHOWS_SOMETHING = RELATIONSHIPS.filter((r) => r !== "probably_unrelated")

type Props = {
  messageId: number
  promiseId: number
  onAdded: () => void
  /** Goes to where the page is already on record. */
  onLeave: () => void
  /** What else can be done with the message, though not while it is being added. */
  children: (adding: boolean) => ReactNode
}

/** Reads the page behind a reader's link, and puts it on the record once the reviewer has picked the passage and said what it shows. */
export function ReaderLink({ messageId, promiseId, onAdded, onLeave, children }: Props) {
  const read = useReadLink()
  const add = useAddLink()
  const page = read.data
  return (
    <>
      <div className="mt-1 flex w-full flex-wrap gap-2.5 narrow:grid">
        <Button variant={page ? "secondary" : "default"} className="pointer-coarse:h-11" disabled={read.isPending || add.isPending} focusableWhenDisabled onClick={() => {
          add.reset()
          read.mutate(messageId)
        }}>
          {read.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : <BookOpenIcon aria-hidden="true" />}
          {read.isPending ? "Reading…" : page || read.isError ? "Read it again" : "Read this page"}
        </Button>
        {children(add.isPending)}
      </div>
      <p role="status" className={cn("text-sm text-muted-foreground empty:hidden", page && "sr-only")}>
        {read.isPending && "This can take up to 20 seconds."}
        {page && (page.already ? "This page is already known." : `The page is open below. ${counted(page.passages.length, "passage")} to pick from.`)}
      </p>
      {read.isError && <Caution role="alert">{said(read.error)}</Caution>}
      {page && (
        // the room around it is for outlines and the notes' shadows
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} transition={SLIDE} className="-mx-5 -mb-3 w-[calc(100%+2.5rem)] overflow-clip px-5 pb-3">
          <div className="grid gap-5 border-t pt-5">
            <div className="grid justify-items-start gap-2">
              <h4 className="text-lg leading-tight font-[660] tracking-[-0.02em]"><SourceText>{page.title}</SourceText></h4>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
                <span>{[siteOf(page.url), page.published_on && longDay(page.published_on)].filter(Boolean).join(" · ")}</span>
                {!page.official && <Explained about="Not an official site" info="The search only looks at official sites. Check who wrote this before you add it."><Chip>Not an official site</Chip></Explained>}
              </div>
            </div>
            {page.already ? <Already {...page.already} promiseId={promiseId} onLeave={onLeave} /> : <Picking add={add} messageId={messageId} promiseId={promiseId} page={page} onAdded={onAdded} onLeave={onLeave} />}
          </div>
        </motion.div>
      )}
    </>
  )
}

/** The page is a source of this promise, was one, or is suggested: it is decided there, not twice. */
function Already({ link_id, review_status, is_source, promiseId, onLeave }: Schemas["LinkedAlready"] & { promiseId: number; onLeave: () => void }) {
  const waiting = review_status === "unreviewed"
  return (
    <div className="grid justify-items-start gap-3.5">
      <p>
        {waiting ? "The search found this page too. It’s waiting to be judged." : is_source ? "This page is already a source for this promise." : "Someone checked this page for this promise before and turned it down."}
      </p>
      <Link to={waiting ? `${REVIEW}?${new URLSearchParams({ stage: "review", match: String(link_id) })}` : promisePath(promiseId)} onClick={onLeave} className={buttonVariants({ size: "pill" })}>
        {waiting ? "Judge it" : "Open the promise"}
      </Link>
    </div>
  )
}

function Picking({ add, messageId, promiseId, page, onAdded, onLeave }: Omit<Props, "children"> & { add: ReturnType<typeof useAddLink>; page: Schemas["ReaderLinkView"] }) {
  const id = useId()
  const [passage, setPassage] = useState<number | null>(null)
  const [relationship, setRelationship] = useState<Relationship | null>(null)
  const [shown, setShown] = useState(A_FEW)
  const list = useRef<HTMLDivElement>(null)
  const missing = [passage === null && "pick a passage", relationship === null && "say how it relates"].filter(Boolean).join(" and ")

  return (
    <>
      <div className="grid justify-items-start gap-2.5">
        <h4 id={`${id}-passage`} className="font-[600]">Which passage shows something?</h4>
        <RadioGroup ref={list} aria-labelledby={`${id}-passage`} value={passage} onValueChange={(v) => setPassage(v as number)} disabled={add.isPending} className="gap-2.5">
          {page.passages.slice(0, shown).map((text, i) => (
            <label key={i} className="flex cursor-pointer gap-3 rounded-xl bg-background p-4 edged has-data-checked:shadow-[0_0_0_2.5px_var(--foreground)]">
              <RadioGroupItem value={i} aria-labelledby={`${id}-${i}`} className="mt-1" />
              {/* a long one opens when it is picked */}
              <SourceText id={`${id}-${i}`} className={cn("type-source text-[1.0625rem]", passage !== i && "line-clamp-5")}>{readableQuote(text)}</SourceText>
            </label>
          ))}
        </RadioGroup>
        {shown < page.passages.length ? (
          <Button
            variant="secondary"
            className="pointer-coarse:h-11"
            onClick={() => {
              setShown(shown + A_FEW)
              // the button goes away with the last ones: on to the first of the new ones
              requestAnimationFrame(() => list.current?.querySelectorAll<HTMLElement>("[role=radio]")[shown]?.focus())
            }}
          >
            Show more
          </Button>
        ) : page.passage_count > page.passages.length && (
          <p className="text-sm text-muted-foreground">These are the {page.passages.length} likeliest of {page.passage_count} passages. Open the link to read the rest.</p>
        )}
      </div>
      <div className="@container grid gap-2.5">
        <div className="flex items-center gap-1">
          <h4 id={`${id}-relates`} className="font-[600]">How does it relate?</h4>
          <InfoTip about="How does it relate?"><RelationshipHelp /></InfoTip>
        </div>
        <RelationshipChoice value={relationship} onChange={setRelationship} answers={SHOWS_SOMETHING} labelledBy={`${id}-relates`} disabled={add.isPending} />
        <p className="text-sm text-muted-foreground">Is it about something else? Then delete the message.</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button
          size="pill"
          disabled={!!missing || add.isPending}
          focusableWhenDisabled
          aria-describedby={`${id}-next`}
          className="narrow:w-full"
          onClick={() => add.mutate({ id: messageId, passage: page.passages[passage!], relationship: relationship! }, { onSuccess: onAdded })}
        >
          <PlusIcon aria-hidden="true" />
          {add.isPending ? "Adding…" : "Add as a source"}
        </Button>
        <p id={`${id}-next`} className="text-sm text-muted-foreground">{missing ? `First ${missing}.` : "It will be public right away."}</p>
        {add.isError && <div ref={intoView} className="scroll-mb-5"><Caution role="alert">{said(add.error)}</Caution></div>}
        {/* someone decided on it in the meantime */}
        {add.error instanceof NotSent && add.error.status === 409 && <Link to={promisePath(promiseId)} onClick={onLeave} className={buttonVariants({ variant: "secondary", size: "pill" })}>Open the promise</Link>}
      </div>
    </>
  )
}

/** On a phone the answer would appear below the edge of the screen. */
const intoView = (element: HTMLElement | null) => element?.scrollIntoView?.({ block: "nearest" })

/** The API says what is wrong with a page; without its answer it was the way there. */
const said = (error: Error) => (error instanceof TypeError ? "We couldn’t reach the server. Check your connection and try again." : error.message)
