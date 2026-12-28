import { memo, useRef } from "react"
import { ArrowRightIcon } from "lucide-react"

import { SourceText } from "@/components/bilingual"
import { PagePeek } from "@/components/list/page-peek"
import { ResultTag } from "@/components/list/result-tag"
import { TopicTag } from "@/components/topic-tag"
import { NO_TOPIC } from "@/lib/filters"
import { inApp } from "@/lib/in-app"
import type { CityPromise } from "@/lib/promises"
import { useGo } from "@/lib/site-navigation"

/** A promise in the list: its page peeking out, its name, and what the record says. Kept as it is while others come and go: there are hundreds. */
export const PromiseRow = memo(function PromiseRow({ promise, to }: { promise: CityPromise; to: string }) {
  const go = useGo()
  const page = useRef<HTMLSpanElement>(null)
  return (
    <a
      href={to}
      data-promise={promise.id}
      onClick={inApp(() => go(to, { lifted: page.current?.getBoundingClientRect() }))}
      className="group relative grid h-29 scroll-mt-44 scroll-mb-6 grid-cols-[84px_1fr_auto_20px] items-center gap-5.5 overflow-clip rounded-2xl bg-card pr-6 pl-5 shadow-card transition-shadow duration-350 hover:shadow-[0_0_0_1.5px_var(--foreground),0_14px_28px_-14px_#00000045] narrow:h-31 narrow:grid-cols-[56px_1fr] narrow:gap-3.5 narrow:pr-4 narrow:pl-3.5"
    >
      <PagePeek ref={page} page={promise} className="narrow:w-14.5" />
      <SourceText className="grid min-w-0 gap-1.25">
        <span data-searched className="line-clamp-2 text-xl leading-tight font-bold tracking-[-0.03em] narrow:text-lg">{promise.title}</span>
        <span data-searched className="truncate font-source text-base leading-snug font-normal tracking-normal text-muted-foreground narrow:hidden">{promise.quote}</span>
      </SourceText>
      <span className="grid justify-items-end gap-1.5 narrow:col-start-2 narrow:-mt-5.5 narrow:flex narrow:items-center">
        <ResultTag result={promise.result} contractChanged={promise.row.contract_changed} className="narrow:px-2.25 narrow:py-0.5 narrow:text-xs max-[24rem]:whitespace-normal" />
        {promise.topic !== NO_TOPIC.code && <TopicTag code={promise.topic} small="narrow" className="h-7 text-muted-foreground narrow:h-6" />}
      </span>
      <ArrowRightIcon className="size-5 text-muted-foreground/60 transition-[translate,color] duration-350 ease-settle group-hover:translate-x-1.25 group-hover:text-foreground narrow:hidden" aria-hidden="true" />
    </a>
  )
})
