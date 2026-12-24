import { CircleDashedIcon } from "lucide-react"

import { Card, CardTitle } from "@/components/ui/card"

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
      <CardTitle icon={CircleDashedIcon}>Still missing</CardTitle>
      <Gaps gaps={gaps} />
    </Card>
  )
}
