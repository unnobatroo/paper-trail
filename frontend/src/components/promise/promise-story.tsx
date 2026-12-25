import type { CSSProperties, ReactNode } from "react"
import { motion, useReducedMotionConfig, type HTMLMotionProps } from "motion/react"
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, CheckIcon, Link2Icon, QuoteIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { Bilingual, SourceText } from "@/components/bilingual"
import { Fold } from "@/components/fold"
import { ContractNote, OwnReport } from "@/components/evidence-bits"
import { PageLink } from "@/components/page-link"
import { CouncilLetter } from "@/components/promise/council-letter"
import { History } from "@/components/promise/history"
import { MoreAbout } from "@/components/promise/more-about"
import { ReaderMessage } from "@/components/promise/reader-message"
import { SourceClipping } from "@/components/promise/source-clipping"
import { SourceTray } from "@/components/promise/source-tray"
import { CopyButton } from "@/components/site/copy-button"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { Stamp } from "@/components/site/stamp"
import { InfoTip } from "@/components/tips"
import { buttonVariants } from "@/components/ui/button"
import { NO_TOPIC, topicOf } from "@/lib/filters"
import { counted, longDay } from "@/lib/labels"
import { LIFT, NEXT, SLIDE } from "@/lib/motion"
import type { CityPromise } from "@/lib/promises"
import { READING } from "@/lib/reading"
import { isChecked, isProven, resultWording } from "@/lib/results"
import { citation, promiseUrl } from "@/lib/reuse"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"
import { lastSearched, sourcesOf, type Recorded } from "@/lib/trail"

type Props = {
  promise: CityPromise
  /** The addresses around it. */
  list: string
  previous: string | undefined
  next: string | undefined
  /** The strategy itself, when it has an address. */
  pdf: string | undefined
  /** The visitor points at the quote, or at the link to its page. */
  onQuote: () => void
  /** What the mascot looks at instead of the visitor's pointer. */
  lookAt?: () => { x: number; y: number } | undefined
}

/** What the council promised and what happened next, told from top to bottom. */
export function PromiseStory({ promise, list, previous, next, pdf, onQuote, lookAt }: Props) {
  const still = useReducedMotionConfig()
  const takesMessages = useMeta().data?.reader_messages
  const { row, result, page } = promise
  const sources = sourcesOf(row)
  // sources are only shown for a promise whose result rests on them, and only proof makes the mascot glad
  const proven = isProven(result)
  const shown = isChecked(result) ? sources.proof : []
  const others = shown.length ? sources.others : [...sources.proof, ...sources.others]
  const findings = row.trail.flatMap((t) => t.findings)

  return (
    <motion.article key={promise.id} initial="hidden" animate="shown" className="grid min-w-0 gap-4 narrow:relative narrow:z-2 narrow:px-3.5 narrow:pt-3.5 narrow:pb-15">
      <StoryCard order={0}>
        <nav aria-label="Previous and next promise" className="mb-4 flex items-center justify-between gap-3 text-[0.9375rem] print:hidden">
          <TopicTag code={promise.topic} className="max-xl:hidden" />
          <SiteLink to={list} className="flex min-h-11 items-center gap-1.75 text-muted-foreground hover:text-foreground xl:hidden"><ArrowLeftIcon className="size-4.5" aria-hidden="true" />All promises</SiteLink>
          <span className="ml-auto flex gap-2">
            <Step to={previous} label="Previous promise"><ArrowLeftIcon aria-hidden="true" /></Step>
            <Step to={next} label="Next promise"><ArrowRightIcon aria-hidden="true" /></Step>
          </span>
        </nav>
        <h1 tabIndex={-1} className="text-[clamp(1.625rem,2.1vw,2.375rem)] leading-[1.08] font-[660] tracking-[-0.045em] text-balance outline-none">
          <Bilingual text={promise.title} en={promise.mention.note?.title_en} />
        </h1>
        <div onPointerEnter={onQuote} onFocus={onQuote}>
          <Heading className="mt-6">What the council promised</Heading>
          <blockquote className="font-source text-[1.3125rem] leading-[1.42] font-normal tracking-[-0.005em]">
            <SourceText className="marked">{promise.quote}</SourceText>
          </blockquote>
          <p className="mt-3 text-[0.9375rem] text-muted-foreground">Climate strategy, <PageLink url={pdf} page={page} lower /></p>
        </div>
      </StoryCard>
      <StoryCard order={1}>
        <div className="mb-3 flex min-h-8 items-center gap-0.5">
          <Heading className={cn("m-0", result !== "done" && "whitespace-nowrap")}>What happened next</Heading>
          <InfoTip about="How we decide">{resultWording(result).why}</InfoTip>
          {proven && shown.length > 0 && (
            <motion.div
              className="-my-3 -mr-1 ml-auto shrink-0 narrow:hidden"
              initial={still ? false : { opacity: 0, scale: 1.9, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 4 }}
              transition={{ ...LIFT, delay: READING.delay + READING.duration + 0.3 }}
            >
              <Stamp small done={result === "done"}>
                <CheckIcon className="size-4" strokeWidth={3} aria-hidden="true" />
                {resultWording(result).label}
              </Stamp>
            </motion.div>
          )}
        </div>
        <div className="flex items-center gap-4.5">
          <Mascot size={78} lookAt={lookAt} mood={proven && shown.length ? "glad" : "calm"} />
          <div className="grid gap-1.5">
            <p className="text-[1.4375rem] leading-[1.14] font-[640] tracking-[-0.04em] text-balance">{resultWording(result).sentence}</p>
            {row.contract_changed && <ContractNote />}
          </div>
        </div>
        <div className="mt-4.5 grid gap-2.5">
          {shown.length > 0 && <SourceTray>{shown.map((source) => <SourceClipping key={source.ev.id} source={source} />)}</SourceTray>}
          {!shown.length && <p className="text-pretty text-foreground/80">{stillOpen(promise)}</p>}
          {findings.map((finding) => <p key={finding} className="text-destructive">{finding}</p>)}
        </div>
        {others.length > 0 && <OtherPages sources={others} />}
        <History promiseId={promise.id} />
      </StoryCard>
      <StoryCard order={2}>
        <Heading className="mt-0 mb-4">At a glance</Heading>
        <MoreAbout row={row} pdf={pdf} />
      </StoryCard>
      <StoryCard order={3} className="flex flex-wrap gap-2.5 narrow:*:flex-auto print:hidden">
        <CouncilLetter row={row} />
        <CopyButton icon={Link2Icon} label="Copy link" text={() => promiseUrl(row)} />
        <CopyButton icon={QuoteIcon} label="Cite" text={() => citation(row)} />
        {takesMessages && row.commitments.length > 0 && (
          <div className="mt-2.5 grid basis-full gap-2.5 border-t pt-3.5 narrow:basis-full">
            <p className="text-sm text-muted-foreground">Know more about this one?</p>
            <div className="flex flex-wrap gap-2.5 *:flex-auto">
              <ReaderMessage promiseId={promise.id} kind="source" />
              <ReaderMessage promiseId={promise.id} kind="problem" />
            </div>
          </div>
        )}
      </StoryCard>
    </motion.article>
  )
}

/** What there is to say while nothing can be shown. */
function stillOpen({ result, row }: CityPromise): string {
  const matches = row.pending.length
  if (result === "review" && matches)
    return `There ${matches === 1 ? "is 1 possible match" : `are ${matches} possible matches`} waiting. We only show a source once a person has read it.`
  if (result === "unsearched") return "It’s in the queue."
  const searched = lastSearched(row)
  return `${searched ? `We last looked on ${longDay(searched)}. ` : ""}That doesn’t mean nothing happened: it may not be online, or we may have missed it.`
}

const RISE = {
  hidden: { opacity: 0, y: 14 },
  shown: (order: number) => ({ opacity: 1, y: 0, transition: { ...SLIDE, delay: order * NEXT } }),
}

const StoryCard = ({ order, className, ...props }: { order: number } & HTMLMotionProps<"div">) => <motion.div custom={order} variants={RISE} className={cn("layer-card min-w-0 p-6 narrow:p-4.5", className)} {...props} />

const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn("mb-3 text-[0.9375rem] font-[600] text-muted-foreground", className)}>{children}</h2>

/** The topic it belongs to, on the paper of its colour. Nothing where the API knows no topics. */
function TopicTag({ code, className }: { code: string; className?: string }) {
  const topic = topicOf(code, useMeta().data?.topics ?? [])
  if (!topic) return null
  const { icon: Icon, color } = topicLook(code)
  return (
    <span style={{ "--note": color } as CSSProperties} className={cn("flex h-8 items-center gap-1.75 rounded-lg px-2.5 text-sm font-[620]", code === NO_TOPIC.code ? "bg-soft" : "light note-paper", className)}>
      <Icon className="size-4" aria-hidden="true" />
      {topic.label}
    </span>
  )
}

/** To the promise before or after; at the end of the list it stays, faint, so the other one keeps its place. */
function Step({ to, label, children }: { to: string | undefined; label: string; children: ReactNode }) {
  const look = buttonVariants({ variant: "secondary", size: "icon-lg" })
  if (!to) return <a role="link" aria-disabled="true" aria-label={label} className={`${look} cursor-default opacity-35`}>{children}</a>
  return <SiteLink to={to} aria-label={label} className={look}>{children}</SiteLink>
}

function OtherPages({ sources }: { sources: Recorded[] }) {
  return (
    <Fold summary={`${counted(sources.length, "other page")} we read that didn’t show it`}>
      {sources.map(({ ev }) => (
        <div key={ev.id} className="border-t">
          <a href={ev.url} target="_blank" rel="noreferrer" className="block py-2 leading-[1.35] hover:underline pointer-coarse:py-3">
            <SourceText>{ev.title || ev.url}</SourceText>
            <ArrowUpRightIcon className="ml-1 inline size-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          {ev.progress_report && <div className="pb-2.5"><OwnReport /></div>}
        </div>
      ))}
    </Fold>
  )
}
