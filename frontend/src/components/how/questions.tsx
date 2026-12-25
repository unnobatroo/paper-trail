import { PlusIcon } from "lucide-react"

import { SectionHeading } from "@/components/site/section-heading"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

const QUESTIONS = [
  { ask: "Does the council run this?", answer: "No. It’s independent and open source, and it only uses what official websites have published." },
  { ask: "Why is everything in Hungarian?", answer: "Because the plan is. We keep the original sentences so you can see exactly what was written, and your browser can translate the page." },
  { ask: "You missed a source. Where do I send it?", answer: "Open an issue on GitHub or write to the address on the About page. A link to an official page helps the most." },
  { ask: "Can I use this in an article or a class?", answer: "Yes. Every promise has its own link that you can cite, and you can download the whole list as a spreadsheet." },
  { ask: "Can I use it where I live?", answer: "Not yet. Every council writes its plan differently, so each one takes work. Münster is next, as a small test." },
]

/** What people ask about the site, one answer open at a time. */
export function Questions() {
  return (
    <section aria-labelledby="questions" className="mx-auto mb-12 max-w-190">
      <SectionHeading id="questions" title="Questions" className="mb-7" />
      <Accordion hiddenUntilFound defaultValue={[QUESTIONS[0].ask]} className="gap-2.5">
        {QUESTIONS.map(({ ask, answer }) => (
          <AccordionItem key={ask} value={ask} className="rounded-2xl bg-card shadow-card not-last:border-b-0">
            <AccordionTrigger className="min-h-15.5 items-center gap-4 rounded-2xl px-5.5 text-lg leading-tight font-[620] tracking-[-0.025em] hover:no-underline **:data-[slot=accordion-trigger-icon]:hidden!">
              {ask}
              <PlusIcon className="size-5 shrink-0 transition-transform duration-350 group-aria-expanded/accordion-trigger:rotate-45" aria-hidden="true" />
            </AccordionTrigger>
            <AccordionContent className="max-w-[38em] px-5.5 pt-1 pb-5.5 text-[1.0625rem] leading-normal text-foreground/80">{answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  )
}
