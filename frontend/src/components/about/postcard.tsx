import { useRef } from "react"
import { ArrowUpRightIcon } from "lucide-react"
import { motion, useTransform } from "motion/react"

import envelope from "@/assets/objects/envelope.webp"
import { Mascot } from "@/components/site/mascot"
import { buttonVariants } from "@/components/ui/button"
import { useScrolled } from "@/hooks/use-scrolled"

/** How to reach the maker: a letter that slides out of its envelope. */
export function Postcard() {
  const place = useRef<HTMLElement>(null)
  const out = useScrolled(place, "0 0.8", "1 1")
  const y = useTransform(out, [0, 1], ["62%", "0%"])
  return (
    <section ref={place} aria-labelledby="hi" className="relative mx-auto max-w-170">
      <motion.div style={{ y }} className="light mx-9 flex items-start gap-6 rounded-t-[3px] bg-white px-8.5 pt-8 pb-12 text-foreground shadow-paper brightness-(--paper-light) narrow:mx-4 narrow:gap-3 narrow:px-5 narrow:pt-6">
        <div>
          <h2 id="hi" className="mb-3 section-title">Contact</h2>
          <p className="font-hand text-[1.3125rem] leading-[1.45]">If something here is wrong or a source is missing, write to me. Same if you want this for your own council.</p>
        </div>
        <Mascot size={96} mood="glad" className="shrink-0" />
      </motion.div>
      <div className="light relative -mt-7 aspect-[900/656] text-ink brightness-(--paper-light) narrow:aspect-[1.15]">
        <img src={envelope} alt="" loading="lazy" width={1360} height={992} className="absolute inset-0 size-full drop-shadow-lying" />
        <div className="absolute inset-x-[13%] bottom-[14%] narrow:inset-x-[8%] narrow:bottom-[9%]">
          <a href="mailto:me@jismailov.com" className="block w-fit border-b-2 border-ink/35 py-1.5 font-hand text-[2rem] leading-tight whitespace-nowrap transition-colors hover:border-ink narrow:text-[1.5rem]">me@jismailov.com</a>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 narrow:mt-4">
            <a href="https://jismailov.com" className={buttonVariants({ size: "pill" })}>jismailov.com<ArrowUpRightIcon aria-hidden="true" /></a>
            <a href="https://github.com/unnobatroo/paper-trail" className="inline-flex min-h-11 items-center font-[620] underline decoration-current/40 underline-offset-4 hover:decoration-current">The code</a>
          </div>
        </div>
      </div>
    </section>
  )
}
