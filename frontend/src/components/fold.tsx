import type { ReactNode } from "react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

/** Something of less weight, folded away behind a line that says what it is. The browser's own search still finds what is in it. */
export function Fold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <Accordion hiddenUntilFound>
      <AccordionItem>
        <AccordionTrigger className="flex-none items-center gap-1.5 py-2.5 text-base text-muted-foreground hover:text-foreground hover:no-underline">{summary}</AccordionTrigger>
        <AccordionContent className="grid gap-2 text-base [&_a]:no-underline [&_a]:hover:underline">{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
