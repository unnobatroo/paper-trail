import { Arrive } from "@/components/site/arrive"
import { Clip } from "@/components/site/clip"
import { SectionHeading } from "@/components/site/section-heading"
import { Thing } from "@/components/site/thing"

const LIMITS = [
  "It misses things: a lot never goes online.",
  "Most sources are the council’s own pages, so not independent.",
  "We haven’t measured how often it’s right. Read the source yourself.",
]

/** What the site can't do, on a page from a notebook. */
export function Limits() {
  return (
    <section aria-labelledby="limits" className="mb-27.5 grid grid-cols-[1fr_1.35fr] items-center gap-16 narrow:mb-16 narrow:grid-cols-1 narrow:gap-0">
      <SectionHeading id="limits" title="What it can’t do" className="mb-0 text-left narrow:mb-7 narrow:text-center">Read this before you quote anything.</SectionHeading>
      <Arrive className="relative">
        <Clip at={76} />
        <ol className="light notebook rounded-[3px] py-9 pr-8 pl-20 font-hand text-2xl shadow-paper narrow:pr-5 narrow:pb-22 narrow:pl-14 narrow:text-xl">
          {LIMITS.map((limit, i) => (
            <li key={limit} className="relative not-last:mb-9">
              <span aria-hidden="true" className="absolute -left-10 text-(--ruby-11) narrow:-left-8">{i + 1}.</span>
              {limit}
            </li>
          ))}
        </ol>
        <Thing name="pencil" className="absolute -right-14 -bottom-10 drop-shadow-lying narrow:-right-3 narrow:-bottom-8" />
      </Arrive>
    </section>
  )
}
