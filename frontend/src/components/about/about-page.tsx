import { useRef, type CSSProperties, type ReactNode } from "react"
import { motion, useReducedMotionConfig } from "motion/react"

import portrait from "@/assets/objects/portrait.webp"
import { Belongings } from "@/components/about/belongings"
import { Postcard } from "@/components/about/postcard"
import { Receipt } from "@/components/about/receipt"
import { Highlight } from "@/components/site/highlight"
import { SectionHeading } from "@/components/site/section-heading"
import { Sketch } from "@/components/site/sketch"
import { Clip } from "@/components/site/clip"
import { Thing } from "@/components/site/thing"
import { useScrolled } from "@/hooks/use-scrolled"
import { DRAW } from "@/lib/motion"

/** Who makes this, why, and what it is made of. */
export function AboutPage() {
  return (
    <div className="mx-auto max-w-[67.5rem] px-6 pt-30 pb-27.5 narrow:px-4.5 narrow:pt-23 narrow:pb-17.5">
      <section className="mb-27.5 grid grid-cols-[23rem_1fr] items-center gap-16 narrow:mb-16 narrow:grid-cols-1 narrow:gap-9">
        <Portrait />
        <div>
          <h1 tabIndex={-1} className="mb-8 page-title narrow:mb-6 narrow:text-center">I’m <Highlight>Jalol</Highlight></h1>
          <div className="panel relative p-8.5 text-[1.1875rem] leading-[1.5] text-pretty *:not-last:mb-4 narrow:p-5.5 narrow:text-[1.0625rem]">
            <Clip at={82} />
            <p>I went to SB64, the UN climate talks in Bonn, and I was shocked by how much information there is and that none of it has a clean structure. When you write code, you open a Git repository and see what changed, when it changed and who changed it. Climate plans have nothing like that.</p>
            <p>Then I started digging and found out that a lot of these documents just get scrapped. That annoyed me, so I started building Paper Trail.</p>
            <p>It starts with Józsefváros, the 8th district of Budapest, because I live here and study computer science at ELTE.</p>
            <p className="pt-1 font-hand text-[1.75rem] leading-none">Jalol</p>
          </div>
        </div>
      </section>

      <Belongings />

      <section aria-labelledby="line" className="mb-27.5 narrow:mb-16">
        <SectionHeading id="line" title="Where it works" />
        <div className="panel relative grid grid-cols-3 gap-6 px-10 pt-31 pb-9 narrow:grid-cols-1 narrow:gap-8 narrow:py-8 narrow:pr-6 narrow:pl-27">
          <Track className="absolute inset-x-10 top-21 h-5 w-[calc(100%-5rem)] narrow:hidden" width={960} height={20} line={[[0, 10], [960, 10]]} />
          <Track className="absolute top-8 bottom-8 left-13 hidden h-[calc(100%-4rem)] w-5 narrow:block" width={20} height={400} line={[[10, 0], [10, 400]]} />
          <RollingTram />
          <Stop name="Józsefváros" where="Budapest, 8th district">The first one. It’s the plan you can read on this site.</Stop>
          <Stop name="Münster" where="Germany">Next up, as a small test with 30 promises.</Stop>
          <Stop name="Your council?" where="Anywhere">Write to me if you want this where you live.</Stop>
        </div>
      </section>

      <Receipt />
      <Postcard />
    </div>
  )
}

/** The maker as a drawing on blue paper. The lines appear from left to right, as if a pen went over the sheet. */
function Portrait() {
  const still = useReducedMotionConfig()
  return (
    <div className="relative mt-6 narrow:mx-auto narrow:mt-5 narrow:w-full narrow:max-w-90">
      <Clip at={66} />
      <figure className="light blueprint rounded-[3px] p-3 shadow-paper">
        <div className="border-2 border-white/70">
          <motion.img src={portrait} fetchPriority="high" alt="Jalol, drawn in white lines on blueprint paper" width={1000} height={1000} className="h-auto w-full" initial={still ? false : { clipPath: "inset(0 100% 0 0)" }} animate={{ clipPath: "inset(0 0% 0 0)" }} transition={{ ...DRAW, delay: 0.3 }} />
          <figcaption className="grid grid-cols-[auto_1fr] border-t-2 border-white/70 font-hand text-base *:px-3.5 *:py-2">
            <span className="border-r-2 border-white/70">Fig. 1</span>
            <span>Jaloliddin Ismailov</span>
          </figcaption>
        </div>
      </figure>
      <Thing name="setsquare" className="absolute -bottom-18 -left-24 -rotate-12 drop-shadow-low narrow:-bottom-13 narrow:-left-7" />
      <Thing name="mug" className="absolute -right-10 -bottom-13 rotate-12 drop-shadow-lying narrow:-right-3 narrow:-bottom-10" />
    </div>
  )
}

/** The tram rides along the line with the scrolling: out of the first stop, on its way to the next. */
function RollingTram() {
  const line = useRef<HTMLDivElement>(null)
  const ridden = useScrolled(line, "0 0.95", "1 0.25", 0.4)
  return (
    <motion.div ref={line} aria-hidden="true" style={{ "--ridden": ridden } as CSSProperties} className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 translate-x-[calc(var(--ridden)*24%)] narrow:translate-x-0 narrow:translate-y-[calc(var(--ridden)*28%)]">
        <Thing name="tram" className="absolute top-1.5 left-16 rotate-[41deg] drop-shadow-low narrow:top-12 narrow:left-1.5 narrow:-rotate-[49deg]" />
      </div>
    </motion.div>
  )
}

function Stop({ name, where, children }: { name: string; where: string; children: ReactNode }) {
  return (
    <div className="relative">
      <span aria-hidden="true" className="absolute -top-12.5 left-0 size-6 rounded-full border-4 border-edge bg-mark dark:border-foreground narrow:top-1 narrow:-left-14.5" />
      <h3 className="text-[1.3125rem] leading-tight font-[670] tracking-[-0.035em]">{name}</h3>
      <p className="mb-2 text-muted-foreground">{where}</p>
      <p className="text-[1.0625rem] leading-[1.4] text-foreground/80">{children}</p>
    </div>
  )
}

const Track = ({ line: [a, b], ...svg }: { width: number; height: number; className: string; line: [number, number][] }) => (
  <Sketch {...svg} stretch strokeWidth={2.5} draw={(p, s) => [p.line(...a, ...b, s)]} />
)
