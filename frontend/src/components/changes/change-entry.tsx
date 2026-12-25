import type { CSSProperties } from "react"
import { motion, useReducedMotionConfig } from "motion/react"
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react"

import { SourceText } from "@/components/bilingual"
import { ContractNote, OwnReport } from "@/components/evidence-bits"
import { SiteLink } from "@/components/site/site-link"
import { promisePath } from "@/lib/address"
import { ANSWERS } from "@/lib/answers"
import { CHANGES, type Change } from "@/lib/changes"
import { longDay } from "@/lib/labels"
import { IN_SIGHT, INKED } from "@/lib/motion"
import { siteOf } from "@/lib/trail"
import { cn } from "@/lib/utils"

/** A correction, once it comes into view: the old word is struck through, then the new one is inked. */
const STRIKING = { before: { scaleX: 0 }, after: { scaleX: 1, transition: { ...INKED, delay: 0.15 } } }
const INKING = { before: { clipPath: "inset(0 100% 0 0)" }, after: { clipPath: "inset(0 0% 0 0)", transition: { ...INKED, delay: 0.4 } } }

type Props = {
  change: Change
  /** On the promise's own page: smaller, dated, and without the promise. */
  own?: boolean
}

/** One change on the public record: what happened, to which promise, why, and with which source, if it was about one. */
export function ChangeEntry({ change: c, own = false }: Props) {
  const still = useReducedMotionConfig()
  const { label, icon: Icon, color } = CHANGES[c.kind]
  const title = <SourceText>{c.promise_title}</SourceText>
  return (
    <article className="relative">
      <span
        aria-hidden="true"
        style={{ "--note": color } as CSSProperties}
        className={cn(
          "light absolute top-3.5 -left-16 grid size-12 place-items-center rounded-full bg-(--note) text-ink narrow:top-3 narrow:-left-11.5 narrow:size-8.5",
          own && "top-3 -left-12.5 size-9 narrow:-left-12.5 narrow:size-9",
        )}
      >
        <Icon className="size-4.5" strokeWidth={2.3} />
      </span>
      <div className={cn("grid justify-items-start gap-2 rounded-2xl bg-card px-6 py-5 shadow-card narrow:px-4.5 narrow:py-4", own && "rounded-xl px-4.5 py-3.5 narrow:py-3.5")}>
        <p className="flex flex-wrap gap-x-2.5 text-[0.9375rem] font-[600] text-muted-foreground">
          {label}
          {own && <time dateTime={c.happened_at} className="font-medium">{longDay(c.happened_at)}</time>}
        </p>
        {!own && (
          <h3 className="text-[1.4375rem] leading-[1.18] font-[650] tracking-[-0.04em] narrow:text-xl">
            {c.promise_id === null ? title : (
              <SiteLink to={promisePath(c.promise_id)} className="group/to">
                {title}
                <ArrowRightIcon className="ml-2 inline size-4.5 align-[-2px] transition-transform duration-350 ease-settle group-hover/to:translate-x-1.25" aria-hidden="true" />
              </SiteLink>
            )}
          </h3>
        )}
        {c.kind === "relationship_changed" && c.relationship_before && c.relationship_after && (
          <motion.p initial={still ? false : "before"} whileInView="after" viewport={IN_SIGHT} className="flex flex-wrap items-center gap-2 font-[600]">
            <del className="relative text-muted-foreground no-underline">
              {ANSWERS[c.relationship_before].label}
              <motion.i aria-hidden="true" variants={STRIKING} className="absolute inset-x-0 top-[54%] h-[0.1em] origin-left bg-current keep-color print:transform-none!" />
            </del>
            <ArrowRightIcon className="size-4" role="img" aria-label="is now" />
            <motion.ins variants={INKING} className="print:[clip-path:none]! rounded-[0.3125rem] bg-mark px-2 text-ink no-underline">{ANSWERS[c.relationship_after].label}</motion.ins>
          </motion.p>
        )}
        {c.contract_changed && <ContractNote />}
        {c.reason && <p className="max-w-[36em] break-words text-foreground/80">{c.reason}</p>}
        {c.source_url && (
          <a href={c.source_url} target="_blank" rel="noreferrer" className="mt-1 flex w-full flex-wrap items-baseline gap-x-3.5 gap-y-1 border-t pt-3 text-[0.9375rem] leading-[1.35] hover:underline">
            <SourceText>{c.source_title || c.source_url}</SourceText>
            <small className="inline-flex items-center gap-0.75 text-sm text-muted-foreground">{siteOf(c.source_url)}<ArrowUpRightIcon className="size-3.5" aria-hidden="true" /></small>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
        {c.progress_report && <OwnReport />}
      </div>
    </article>
  )
}
