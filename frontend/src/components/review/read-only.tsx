import type { ReactNode } from "react"
import { LockIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { useCanReview } from "@/lib/can-review"

/** What can't be changed in this step, and why. It stands at the end of the footer's line, where it moves nothing. */
export function ReadOnly({ stage }: { stage: string }) {
  const canReview = useCanReview()
  const { data: known } = useMeta()
  if (!canReview) {
    return <Locked label="Read-only until you log in" about="Read-only">Everyone can read this. Deciding needs an account.</Locked>
  }
  if (known?.sources_only && !["readers", "review", "done"].includes(stage)) {
    return <Locked label="Only sources can be changed here" about="What this site can save">You can judge and correct sources, and mark promises as done. Confirming and searching happen before the data is published.</Locked>
  }
  return null
}

function Locked({ label, about, children }: { label: string; about: string; children: ReactNode }) {
  return (
    <p role="note" className="flex items-center gap-1.5 whitespace-nowrap">
      <LockIcon className="size-3.5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      {label}
      <InfoTip about={about}>{children}</InfoTip>
    </p>
  )
}
