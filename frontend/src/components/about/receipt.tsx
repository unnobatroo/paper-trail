import { useRef } from "react"
import { motion, useInView, useReducedMotionConfig } from "motion/react"

import { SectionHeading } from "@/components/site/section-heading"
import { DRAW } from "@/lib/motion"

const BORROWED = [
  { name: "Qwen3", does: "reads the strategy", href: "https://github.com/QwenLM/Qwen3" },
  { name: "PostgreSQL + pgvector", does: "stores the data", href: "https://github.com/pgvector/pgvector" },
  { name: "FastAPI", does: "runs the server", href: "https://fastapi.tiangolo.com" },
  { name: "React", does: "draws the pages", href: "https://react.dev" },
  { name: "Motion", does: "the animations", href: "https://motion.dev" },
  { name: "Rough.js", does: "the hand-drawn lines", href: "https://roughjs.com" },
  { name: "Khushmeen’s doodles", does: "the small drawings", href: "https://khushmeen.com/icons.html" },
  { name: "Mona Sans", does: "the typeface", href: "https://github.com/github/mona-sans" },
]

/** The open source work the site is made of, as a till would print it. */
export function Receipt() {
  const till = useRef<HTMLDivElement>(null)
  const still = !!useReducedMotionConfig()
  const seen = useInView(till, { once: true, amount: 0.3 })
  const printed = seen || still
  return (
    <section aria-labelledby="borrowed" className="mb-27.5 grid grid-cols-[1fr_1.2fr] items-center gap-16 narrow:mb-16 narrow:grid-cols-1 narrow:gap-0">
      <SectionHeading id="borrowed" title="Built with" className="mb-0 text-left narrow:mb-7 narrow:text-center">Paper Trail is built on free, open source work by other people.</SectionHeading>
      {/* not printed yet, its links are out of sight above the till, where the keyboard would go on through them */}
      <div ref={till} onFocus={() => !printed && till.current?.scrollIntoView({ block: "center" })} className="mx-auto w-full max-w-108">
        <div aria-hidden="true" className="relative z-1 h-5 rounded-full bg-(--sand-12) shadow-[inset_0_-5px_4px_#0006,0_3px_5px_#0004] dark:bg-(--sand-7)" />
        <div className="-mt-2.5 overflow-clip px-4 pb-8">
          <motion.div
            className="light bg-white px-6 pt-9 pb-7 text-foreground shadow-paper brightness-(--paper-light) [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/0.875rem_100%]"
            initial={false} animate={{ y: printed ? "0%" : "-100%" }} transition={still ? { duration: 0 } : DRAW}
          >
            <ul>
              {BORROWED.map(({ name, does, href }) => (
                <li key={name}>
                  <a href={href} className="group -mx-2 flex items-baseline gap-2.5 rounded-md px-2 py-2 hover:bg-soft">
                    <span className="min-w-0"><b className="block text-[1.0625rem] leading-tight font-[650] tracking-[-0.025em] underline-offset-3 group-hover:underline">{name}</b><span className="font-hand text-base leading-tight text-muted-foreground">{does}</span></span>
                    <i aria-hidden="true" className="min-w-4 flex-1 border-b-2 border-dotted border-(--sand-8)" />
                    <span className="whitespace-nowrap tabular-nums">0 Ft</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t-2 border-dashed border-(--sand-8) pt-4 text-[1.5rem] font-[720] tracking-[-0.04em]"><span>Total</span><span>0 Ft</span></p>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
