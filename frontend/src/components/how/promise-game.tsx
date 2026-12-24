import { useContext, useId, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRightIcon, CheckIcon, RotateCwIcon, XIcon } from "lucide-react"

import { SourceText } from "@/components/bilingual"
import { Mascot } from "@/components/site/mascot"
import { SectionHeading } from "@/components/site/section-heading"
import { Stamp } from "@/components/site/stamp"
import { TopCard } from "@/components/site/top-card"
import { Button } from "@/components/ui/button"
import { FADE, LIFT } from "@/lib/motion"
import { StrategyMapContext } from "@/lib/strategy-map"

type Sentence = { page: number; says: string; original: string; promise: boolean; why: string }

const SENTENCES: Sentence[] = [
  { page: 44, says: "Proposals are only printed on paper if a councillor asks for it.", original: "Az előterjesztések papír alapú nyomtatása csak külön képviselői kérésre történik meg.", promise: true, why: "It’s a small one, but you can check whether they still print them." },
  { page: 13, says: "Summer heatwaves will be a growing problem in the district.", original: "Az éghajlatváltozással a kerületben egyre nagyobb problémát fog okozni a nyári hőhullámok kialakulása.", promise: false, why: "This is a forecast. It says what the weather will do, not what the council will do." },
  { page: 136, says: "Once a year, the council holds a public hearing on how the strategy is going.", original: "A képviselő-testület évi egy alkalommal nyilvános közmeghallgatást tart a klímastratégia megvalósításának előrehaladásáról.", promise: true, why: "It says who does it and how often, so you can check it." },
  { page: 108, says: "66.9% would join a community garden.", original: "66,9% lenne partner közösségi kertben.", promise: false, why: "This comes from a survey, and the council isn’t committing to anything here." },
  { page: 82, says: "We’ll take away residents’ shared garden waste.", original: "Lakosság részére biztosítjuk a közösségi zöldhulladék elszállítását.", promise: true, why: "The council says it will do this, so we can look for it." },
  { page: 154, says: "Forest in the district: 0 hectares.", original: "kerület erdőterülete: 0 ha", promise: false, why: "It’s a number about the district, and nobody is saying they’ll change it." },
]

/** Six real sentences from the strategy, for the visitor to sort as the search does. */
export function PromiseGame() {
  const [at, setAt] = useState(0)
  const [answers, setAnswers] = useState<boolean[]>([])
  // from the second card on, the one button that is always there takes over the focus from the last card's
  const [played, setPlayed] = useState(false)
  const asked = useId()
  const pages = useContext(StrategyMapContext)?.pages
  const sentence = SENTENCES[at] as Sentence | undefined
  const answered = answers.length > at
  const answer = (said: boolean) => setAnswers([...answers, said])
  const next = () => {
    setPlayed(true)
    setAt(at + 1)
  }
  const right = answers.filter((said, i) => said === SENTENCES[i].promise).length

  return (
    <section aria-labelledby="game" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="game" title="Is this a promise?">Here are six sentences from the plan. Some of them are promises and some only sound like one.</SectionHeading>
      <div className="mx-auto grid min-h-104 max-w-150 *:[grid-area:1/1] narrow:min-h-118 max-[23.4rem]:min-h-133">
        {/* the cards that are still to come */}
        {[2, 1].map((below) => at + below <= SENTENCES.length && <span key={below} aria-hidden="true" className="panel" style={{ transform: `translateY(${below * 9}px) scale(${1 - below * 0.025})` }} />)}
        <AnimatePresence initial={false}>
          <TopCard key={at} tossed={sentence?.promise ? "right" : "left"} className="relative" initial={{ y: 9, scale: 0.975 }}>
            {sentence ? (
              <>
                <p className="flex justify-between font-hand text-[1.0625rem] text-muted-foreground"><span>page {sentence.page}</span><span>{at + 1} of {SENTENCES.length}</span></p>
                <p id={`${asked}${at}`} className="mt-6 text-[1.75rem] leading-[1.14] font-[640] tracking-[-0.04em] text-balance narrow:text-[1.4375rem]">{sentence.says}</p>
                <SourceText className="mt-3.5 block font-source text-[1.125rem] leading-[1.4] text-muted-foreground">{sentence.original}</SourceText>
                <div aria-live="polite" className="grid grow place-items-center py-5">
                  {answered && (
                    <>
                      {/* on the card's corner, so the room in the middle is for the words */}
                      <motion.div className="absolute -right-5 -bottom-4 z-1 narrow:right-2.5 narrow:-bottom-9.5" initial={{ scale: 1.25, opacity: 0, rotate: -5 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={LIFT}>
                        <Stamp color={sentence.promise ? undefined : "var(--sand-4)"} className="px-3.5 py-2.5 text-[1.1875rem] whitespace-nowrap">{sentence.promise ? <CheckIcon className="size-5" strokeWidth={3} aria-hidden="true" /> : <XIcon className="size-5" strokeWidth={3} aria-hidden="true" />}{sentence.promise ? "Promise" : "Not a promise"}</Stamp>
                      </motion.div>
                      <motion.p className="max-w-[26em] text-center text-[1.1875rem] leading-[1.4] text-balance narrow:text-[1.0625rem]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={FADE}>
                        <b className="font-[670]">{answers[at] === sentence.promise ? "Correct." : "Not quite."}</b> {sentence.why}
                      </motion.p>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button autoFocus={played} aria-describedby={answered ? undefined : `${asked}${at}`} size="pill" onClick={() => (answered ? next() : answer(true))}>
                    {!answered ? "It’s a promise" : <>{at + 1 < SENTENCES.length ? "Next" : "See the result"}<ArrowRightIcon aria-hidden="true" /></>}
                  </Button>
                  {/* this button goes away: the first one, which stays, takes over the focus */}
                  {!answered && <Button size="pill" variant="secondary" onClick={(e) => { (e.currentTarget.previousElementSibling as HTMLElement).focus({ preventScroll: true }); answer(false) }}>It’s not</Button>}
                </div>
              </>
            ) : (
              <div className="grid h-full place-content-center justify-items-center gap-4 text-center">
                <Mascot size={120} mood={right >= 4 ? "glad" : "lost"} />
                <p className="text-[2.25rem] leading-none font-[660] tracking-[-0.05em]">{right} out of {SENTENCES.length}</p>
                <p className="max-w-[24em] text-[1.125rem] leading-[1.4] text-foreground/80">That was six sentences.{pages && ` The whole plan is ${pages} pages.`}</p>
                <Button autoFocus size="pill" variant="secondary" onClick={() => { setAt(0); setAnswers([]) }}><RotateCwIcon aria-hidden="true" />Again</Button>
              </div>
            )}
          </TopCard>
        </AnimatePresence>
      </div>
    </section>
  )
}
