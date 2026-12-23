import { useRef } from "react"
import { ArrowRightIcon } from "lucide-react"

import { SourceText } from "@/components/bilingual"
import { ResultTag } from "@/components/list/result-tag"
import { Paper } from "@/components/paper/paper"
import { inApp } from "@/lib/in-app"
import type { CityPromise } from "@/lib/promises"
import { useGo } from "@/lib/site-navigation"

/** A promise in the list: its page peeking out, its name, and what the record says. */
export function PromiseRow({ promise, to }: { promise: CityPromise; to: string }) {
  const go = useGo()
  const page = useRef<HTMLSpanElement>(null)
  return (
    <a
      href={to}
      onClick={inApp(() => go(to, { lifted: page.current?.getBoundingClientRect() }))}
      className="group relative grid h-29 grid-cols-[84px_1fr_auto_20px] items-center gap-5.5 overflow-clip rounded-2xl bg-card pr-6 pl-5 shadow-[0_0_0_1px_var(--border)] transition-shadow duration-180 hover:shadow-[0_0_0_1.5px_var(--foreground),0_14px_28px_-14px_#00000045] narrow:h-31 narrow:grid-cols-[56px_1fr] narrow:gap-3.5 narrow:pr-4 narrow:pl-3.5"
    >
      <span aria-hidden="true" className="relative self-stretch">
        <span
          ref={page}
          className="light absolute top-4.5 w-21 -rotate-3 paper page-shape transition-[translate,rotate] duration-220 ease-settle group-hover:-translate-y-2.5 group-hover:rotate-1 narrow:w-14.5"
        >
          <Paper promise={promise} />
        </span>
      </span>
      <span className="grid min-w-0 gap-1.25">
        <SourceText className="line-clamp-2 text-[1.188rem] leading-[1.22] font-[640] tracking-[-0.03em] narrow:text-[1.062rem]">{promise.title}</SourceText>
        <SourceText className="truncate font-source text-base leading-[1.3] font-normal tracking-normal text-muted-foreground narrow:hidden">{promise.quote}</SourceText>
      </span>
      <ResultTag result={promise.result} className="narrow:col-start-2 narrow:-mt-5.5 narrow:justify-self-start narrow:px-2.25 narrow:py-0.5 narrow:text-[0.7812rem]" />
      <ArrowRightIcon className="size-5 text-muted-foreground/60 transition-[translate,color] duration-200 ease-settle group-hover:translate-x-1.25 group-hover:text-foreground narrow:hidden" aria-hidden="true" />
    </a>
  )
}
