import { useState } from "react"
import { AnimatePresence } from "motion/react"
import { ArrowRightIcon, ShuffleIcon } from "lucide-react"

import folder from "@/assets/objects/folder.webp"
import { SourceText } from "@/components/bilingual"
import { ContractNote } from "@/components/evidence-bits"
import { Depth } from "@/components/site/depth"
import { Mascot } from "@/components/site/mascot"
import { SectionHeading } from "@/components/site/section-heading"
import { SiteLink } from "@/components/site/site-link"
import { TopCard } from "@/components/site/top-card"
import { Button, buttonVariants } from "@/components/ui/button"
import { promisePath } from "@/lib/address"
import { promiseOf, type CityPromise } from "@/lib/promises"
import { resultWording } from "@/lib/results"
import { OTHER, topicLook } from "@/lib/topics"

/** Promises that are fun to stumble on, by the id of a mention, in plain words. */
const DIP = [
  { id: 646, says: "Older people who get help at home are told when extreme weather is coming." },
  { id: 203, says: "Some blocks could go completely car-free." },
  { id: 237, says: "Pocket gardens in the courtyards of apartment houses, with money and advice from the council." },
  { id: 487, says: "Public film nights about the climate." },
  { id: 269, says: "A yearly contest to make courtyards and balconies greener." },
  { id: 454, says: "Green businesses could pay less local tax, or none." },
  { id: 171, says: "One committee gets a say on every proposal that touches the climate." },
]

/** One promise at a time, pulled from the pile. */
export function LuckyDip({ promises }: { promises: CityPromise[] }) {
  // one that is no longer in the data is left out
  const pile = DIP.flatMap(({ id, says }) => {
    const promise = promiseOf(promises, id)
    return promise ? [{ promise, says }] : []
  })
  const [pulled, setPulled] = useState(0)
  if (!pile.length) return null
  const { promise, says } = pile[pulled % pile.length]
  const { icon: Icon, color } = topicLook(promise.topic)
  return (
    <section aria-labelledby="dip" className="mx-auto mb-40 grid max-w-[75rem] grid-cols-[1fr_1.4fr] items-center gap-16 px-6 narrow:mb-16 narrow:grid-cols-1 narrow:gap-0 narrow:px-4.5">
      <div className="narrow:grid narrow:justify-items-center">
        <Mascot size={96} className="mb-4.5" />
        <SectionHeading id="dip" title="A promise at random" className="mb-7 text-left narrow:text-center">There’s more in the plan than trees and solar panels.</SectionHeading>
        <Button size="pill" onClick={() => setPulled(pulled + 1)} className="narrow:mb-8"><ShuffleIcon aria-hidden="true" />Show another</Button>
      </div>
      <div className="relative">
        <Depth by={-14} className="pointer-events-none absolute -right-10 -left-16 -inset-y-14 narrow:hidden"><img src={folder} alt="" loading="lazy" width={1478} height={999} className="mx-auto h-auto w-full rotate-2 drop-shadow-lying" /></Depth>
        <div aria-live="polite" className="relative grid min-h-90 *:[grid-area:1/1] narrow:min-h-96">
          {[2, 1].map((below) => <span key={below} aria-hidden="true" className="panel absolute inset-0" style={{ transform: `rotate(${below * 1.6}deg) translateY(${below * 5}px)` }} />)}
          <AnimatePresence initial={false}>
            <TopCard key={pulled} initial={{ rotate: 1.6, y: 5 }}>
              <p className="flex items-center gap-3 font-hand text-[1.0625rem] text-muted-foreground"><span style={{ background: color === OTHER.color ? "var(--sand-4)" : color }} className="light grid size-10 place-items-center rounded-lg text-ink"><Icon className="size-5" aria-hidden="true" /></span>page {promise.page}</p>
              <h3 className="mt-5 text-[1.75rem] leading-[1.12] font-[650] tracking-[-0.045em] narrow:text-[1.4375rem]">{says}</h3>
              <SourceText className="mt-3 line-clamp-3 font-source text-[1.0625rem] leading-[1.4] text-muted-foreground">{promise.quote}</SourceText>
              {promise.row.contract_changed && <ContractNote className="mt-3" />}
              <p className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                <span className="font-[620]">{resultWording(promise.result).label}</span>
                <SiteLink to={promisePath(promise.id)} className={buttonVariants({ variant: "secondary", size: "pill" })}>Open it<ArrowRightIcon aria-hidden="true" /></SiteLink>
              </p>
            </TopCard>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
