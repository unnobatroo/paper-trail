import { CircleDashedIcon } from "lucide-react"

import { Card, CardTitle } from "@/components/ui/card"

/** The same as the name of what is missing, under a heading that says so. No proof was found: that isn't the same as not done. */
const MISSING: Record<string, string> = {
  "No implementation evidence found yet.": "Proof that something was done",
  "Not confirmed as done.": "Proof that it’s done",
  "No confirmed budget found.": "A confirmed budget",
}

/** What the record doesn't say yet, in the API's words. */
export const Gaps = ({ gaps }: { gaps: string[] }) => (
  <ul className="flex flex-col gap-2">
    {gaps.map((x) => (
      <li key={x} className="grid grid-cols-[1.375rem_minmax(0,1fr)] gap-x-2.5 text-muted-foreground">
        <CircleDashedIcon className="mt-0.5 size-4.5 text-warning" aria-hidden="true" />
        {x}
      </li>
    ))}
  </ul>
)

export function GapsCard({ gaps }: { gaps: string[] }) {
  if (!gaps.length) return null
  return (
    <Card aria-label="Still missing">
      <CardTitle>Still missing</CardTitle>
      <Gaps gaps={gaps.map((x) => MISSING[x] ?? x)} />
    </Card>
  )
}
