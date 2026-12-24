import { useContext, useMemo } from "react"
import { motion } from "motion/react"
import { ArrowRightIcon, CheckIcon, SearchIcon } from "lucide-react"

import glass from "@/assets/objects/glass.webp"
import highlighter from "@/assets/objects/highlighter.webp"
import mug from "@/assets/objects/mug.webp"
import plant from "@/assets/objects/plant.webp"
import { Cutting } from "@/components/how/cutting"
import { Questions } from "@/components/how/questions"
import { Scene } from "@/components/how/scene"
import { Typed } from "@/components/how/typed"
import { Paper } from "@/components/paper/paper"
import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { RubberStamp, STAMPING, Stamp } from "@/components/site/stamp"
import { buttonVariants } from "@/components/ui/button"
import { PROMISES } from "@/lib/address"
import { ANSWERS } from "@/lib/answers"
import { chooseExample, lookedUp } from "@/lib/example"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import { StrategyMapContext } from "@/lib/strategy-map"
import { cn } from "@/lib/utils"

const STAMP_FALLS = 0.55 // seconds

/** How far up the page goes for the whole sentence to stand on the lowest stage (20rem), with some of the page above it. One too long for that shows from its start. */
const sentenceInView = ({ lines }: CityPromise) => {
  const { y, h } = lines.length ? sentenceBox(lines) : { y: 0, h: 0 }
  const down = (part: number) => `${part} * 96% * var(--page-tall)`
  return `min(1rem, max(1.5rem - ${down(y)}, min(6.5rem - ${down(y)}, 18.5rem - ${down(y + h)}), 20rem - ${down(1)}))`
}

/** How a sentence in a plan becomes something one can check, played with a promise from the record. */
export function HowItWorks({ promises }: { promises: CityPromise[] }) {
  const map = useContext(StrategyMapContext)
  const { promise, sources, proof } = useMemo(() => chooseExample(promises), [promises])

  return (
    <div className="mx-auto w-full max-w-[67.5rem] px-6 pt-30 pb-27.5 narrow:px-4.5 narrow:pt-23 narrow:pb-17.5">
      <div className="mb-14 grid justify-items-center gap-4.5 text-center narrow:mb-9.5">
        <div aria-hidden="true" className="flex items-end gap-6.5 *:[img]:w-21 *:[img]:drop-shadow-[0_12px_10px_#00000040] narrow:*:[img]:w-18">
          <img src={plant} alt="" width={640} height={639} className="h-auto -rotate-12" />
          <Mascot size={112} className="mb-4" />
          <img src={mug} alt="" width={640} height={566} className="h-auto" />
        </div>
        <h1 tabIndex={-1} className="text-[clamp(2.75rem,6vw,5.25rem)] leading-none font-[660] tracking-[-0.06em] outline-none">How it <Highlight>works</Highlight></h1>
        <p className="max-w-[32em] text-xl leading-[1.4] text-balance text-foreground/80">Cities publish long plans full of promises. Then nobody checks. This site does, one sentence at a time.</p>
      </div>

      <Scene
        title="It finds the promise"
        text={`The city’s climate strategy is ${map ? `${map.pages} pages long` : "a long document"}. Every promise in it is marked word for word, so you can always read the original.`}
      >
        {({ on, still }) => (
          <>
          <img src={highlighter} alt="" className="absolute right-4 bottom-3.5 z-3 w-26 rotate-8 drop-shadow-[0_10px_7px_#0003] narrow:w-20" />
          {promise && <motion.div className="light absolute top-0 left-[2%] w-[96%] paper page-shape" style={{ marginTop: sentenceInView(promise) }} initial={false} animate={{ y: on ? 0 : 60 }} transition={{ type: "spring", stiffness: 160, damping: 26 }}>
            <Paper promise={promise} large stroke={{ drawn: on, fresh: !still, delay: 0.45, duration: 1.1 }} />
          </motion.div>}
          </>
        )}
      </Scene>

      <Scene flip title="It looks for what happened" text="It searches the city’s own news, decisions and tenders for anything that matches, and keeps what looks close.">
        {({ on, still }) => (
          <div className="grid gap-3 px-8.5 py-6.5 narrow:p-4.5">
            <img src={glass} alt="" className="absolute right-3.5 bottom-3 z-4 w-30 -rotate-14 drop-shadow-[0_12px_10px_#0004] narrow:w-22" />
            <div className="flex h-12.5 min-w-0 items-center gap-2.5 rounded-full bg-card px-4.5 shadow-[0_0_0_1.5px_var(--edge)]">
              <SearchIcon className="size-4.5 shrink-0" strokeWidth={2.4} />
              <Typed text={lookedUp(promise)} on={on} still={still} />
            </div>
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                initial={false}
                animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 70 }}
                transition={{ type: "spring", stiffness: 240, damping: 24, delay: on && !still ? 0.9 + i * 0.16 : 0 }}
              >
                <Cutting source={sources[i]} />
              </motion.div>
            ))}
          </div>
        )}
      </Scene>

      <Scene title="A person decides" text="Nothing counts as evidence until someone has read it and said so. If they got it wrong, the correction is public too.">
        {({ on, still }) => (
          <div className="grid h-full content-center px-8.5 py-6.5 narrow:p-4.5">
            <Cutting source={proof} large />
            {on && !still && <RubberStamp delay={STAMP_FALLS} />}
            <motion.div className="absolute right-8.5 bottom-11 -rotate-8 narrow:right-4.5" initial={false} animate={{ opacity: on ? 1 : 0 }} transition={{ delay: on && !still ? STAMP_FALLS + STAMPING.inked : 0, duration: 0.01 }}>
              <Stamp><CheckIcon className="size-6.5" strokeWidth={3} />{ANSWERS[proof?.relationship ?? "direct_implementation"].label}</Stamp>
            </motion.div>
          </div>
        )}
      </Scene>

      <Questions />
      <SiteLink to={PROMISES} className={cn(buttonVariants({ size: "pill" }), "mx-auto flex h-15 w-fit px-7.5 text-[1.1875rem]")}>
        Look up a promise
        <ArrowRightIcon className="size-4.75" strokeWidth={2.4} aria-hidden="true" />
      </SiteLink>
    </div>
  )
}
