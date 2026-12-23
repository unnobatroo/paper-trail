import type { ReactNode } from "react"
import { motion, type HTMLMotionProps } from "motion/react"
import { ArrowLeftIcon, ArrowRightIcon, ArrowUpRightIcon, Link2Icon, QuoteIcon } from "lucide-react"

import { Bilingual, SourceText } from "@/components/bilingual"
import { Fold } from "@/components/fold"
import { ContractNote, OwnReport } from "@/components/evidence-bits"
import { PageLink } from "@/components/page-link"
import { CouncilLetter } from "@/components/promise/council-letter"
import { History } from "@/components/promise/history"
import { MoreAbout } from "@/components/promise/more-about"
import { SourceClipping } from "@/components/promise/source-clipping"
import { CopyButton } from "@/components/site/copy-button"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { InfoTip } from "@/components/tips"
import { buttonVariants } from "@/components/ui/button"
import { longDay } from "@/lib/labels"
import type { CityPromise } from "@/lib/promises"
import { isProven, resultWording } from "@/lib/results"
import { citation, promiseUrl } from "@/lib/reuse"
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

/** What the city promised and what happened next, told from top to bottom. */
export function PromiseStory({ promise, list, previous, next, pdf, onQuote, lookAt }: Props) {
  const { row, result, page } = promise
  const sources = sourcesOf(row)
  // sources are only shown for a promise whose result rests on them, and only proof makes the mascot glad
  const proven = isProven(result)
  const shown = proven || result === "reported" ? sources.proof : []
  const others = shown.length ? sources.others : [...sources.proof, ...sources.others]
  const findings = row.trail.flatMap((t) => t.findings)

  return (
    <motion.article
      key={promise.id}
      initial="hidden"
      animate="shown"
      className="min-w-0 pt-21.5 pb-22.5 narrow:relative narrow:z-2 narrow:rounded-t-[1.375rem] narrow:bg-background narrow:px-4.5 narrow:pt-3.5 narrow:pb-15 narrow:shadow-[0_-10px_30px_-12px_#0000004d]"
    >
      <Rise order={0}>
        <nav aria-label="Promises" className="mb-6.5 flex items-center justify-between text-[0.9375rem] narrow:mb-3.5 print:hidden">
          <SiteLink to={list} className="flex min-h-11 items-center gap-1.75 text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-4.5" aria-hidden="true" />All promises</SiteLink>
          <span className="flex gap-2">
            <Step to={previous} label="Previous promise"><ArrowLeftIcon aria-hidden="true" /></Step>
            <Step to={next} label="Next promise"><ArrowRightIcon aria-hidden="true" /></Step>
          </span>
        </nav>
      </Rise>
      <Rise order={1}>
        <h1 tabIndex={-1} className="text-[clamp(1.875rem,3.1vw,2.875rem)] leading-[1.04] font-[660] tracking-[-0.05em] text-balance outline-none">
          <Bilingual text={promise.title} en={promise.mention.note?.title_en} />
        </h1>
      </Rise>
      <Rise order={2} onPointerEnter={onQuote} onFocus={onQuote}>
        <Heading>What the city promised</Heading>
        <blockquote className="font-source text-[1.4375rem] leading-[1.42] font-normal tracking-[-0.005em] narrow:text-[1.312rem]">
          <SourceText className="marked">{promise.quote}</SourceText>
        </blockquote>
        <p className="mt-3 text-[0.9062rem] text-muted-foreground">Climate strategy, <PageLink url={pdf} page={page} lower /></p>
      </Rise>
      <Rise order={3}>
        <div className="mt-9 mb-3 flex items-center gap-0.5 narrow:mt-7">
          <Heading className="m-0 narrow:m-0">What happened next</Heading>
          <InfoTip about="How we decide">{resultWording(result).why}</InfoTip>
        </div>
        <div className="mb-4.5 flex items-center gap-4.5">
          <Mascot size={78} lookAt={lookAt} mood={proven && shown.length ? "glad" : "calm"} />
          <div className="grid gap-1.5">
            <p className="text-[1.625rem] leading-[1.14] font-[640] tracking-[-0.04em] text-balance narrow:text-[1.438rem]">{resultWording(result).sentence}</p>
            {row.contract_changed && <ContractNote />}
          </div>
        </div>
      </Rise>
      {shown.map((source, i) => <Rise key={source.ev.id} order={4 + i}><SourceClipping source={source} /></Rise>)}
      {!shown.length && <Rise order={4}><p className="text-pretty text-foreground/80">{stillOpen(promise)}</p></Rise>}
      {findings.map((finding) => <Rise key={finding} order={5}><p className="mt-3 text-destructive">{finding}</p></Rise>)}
      <Rise order={5}>
        {others.length > 0 && <OtherPages sources={others} />}
        <MoreAbout row={row} pdf={pdf} />
      </Rise>
      <Rise order={6}>
        <History promiseId={promise.id} />
        <div className="mt-7.5 flex flex-wrap gap-2.5 narrow:*:flex-auto print:hidden">
          <CouncilLetter row={row} />
          <CopyButton icon={Link2Icon} label="Copy link" text={() => promiseUrl(row)} />
          <CopyButton icon={QuoteIcon} label="Cite" text={() => citation(row)} />
        </div>
      </Rise>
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
  hidden: { opacity: 0, y: 26 },
  shown: (order: number) => ({ opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 320, damping: 32, delay: 0.16 + order * 0.07 } }),
}

const Rise = ({ order, ...props }: { order: number } & HTMLMotionProps<"div">) => <motion.div custom={order} variants={RISE} {...props} />

const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn("mt-9 mb-3 text-[0.9375rem] font-[600] text-muted-foreground narrow:mt-7", className)}>{children}</h2>

/** To the promise before or after; at the end of the list it stays, faint, so the other one keeps its place. */
function Step({ to, label, children }: { to: string | undefined; label: string; children: ReactNode }) {
  const look = buttonVariants({ variant: "secondary", size: "icon-lg" })
  if (!to) return <a role="link" aria-disabled="true" aria-label={label} className={`${look} cursor-default opacity-35`}>{children}</a>
  return <SiteLink to={to} aria-label={label} className={look}>{children}</SiteLink>
}

function OtherPages({ sources }: { sources: Recorded[] }) {
  return (
    <Fold summary={`${sources.length} other ${sources.length === 1 ? "page" : "pages"} we read that didn’t show it`}>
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
