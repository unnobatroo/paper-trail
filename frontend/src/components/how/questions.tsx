import { PlusIcon } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

const QUESTIONS = [
  { ask: "Is this run by the city?", answer: "No. Paper Trail is an independent open source project. It only uses documents the city has made public." },
  {
    ask: "What does “No evidence found yet” mean?",
    answer: "That the search hasn’t turned up a source that a person confirmed. The city may still have kept the promise: the proof might not be online, or the search missed it.",
  },
  { ask: "What does the AI do?", answer: "It reads the strategy and suggests sources that might match. It can’t confirm anything. People do that." },
  { ask: "Can I use the data?", answer: "Yes. You can download the promises as a spreadsheet, cite any of them, and read the code." },
]

/** What people ask about the site, one answer open at a time. */
export function Questions() {
  return (
    <section aria-labelledby="questions" className="mx-auto mb-12 max-w-190">
      <h2 id="questions" className="mb-3.5 text-[clamp(1.875rem,3vw,2.625rem)] leading-[1.04] font-[660] tracking-[-0.05em]">Good questions</h2>
      <Accordion hiddenUntilFound defaultValue={[QUESTIONS[0].ask]} className="gap-2.5">
        {QUESTIONS.map(({ ask, answer }) => (
          <AccordionItem key={ask} value={ask} className="rounded-2xl bg-card shadow-[0_0_0_1px_var(--border)] not-last:border-b-0">
            <AccordionTrigger className="min-h-15.5 items-center gap-4 rounded-2xl px-5.5 text-lg leading-tight font-[620] tracking-[-0.025em] hover:no-underline **:data-[slot=accordion-trigger-icon]:hidden">
              {ask}
              <PlusIcon className="size-5 shrink-0 transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-45" aria-hidden="true" />
            </AccordionTrigger>
            <AccordionContent className="max-w-[38em] px-5.5 pb-5.5 text-[1.0625rem] leading-normal text-foreground/80">{answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  )
}
