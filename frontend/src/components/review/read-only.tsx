import type { ReactNode } from "react"
import { LockIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { useCanReview } from "@/lib/can-review"

/** What can't be changed in this step, and why. It stands in the header, whose other parts keep their width, so it is always at the same place. */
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
    <p role="note" className="light flex min-h-10 w-fit items-center gap-2 rounded-full bg-(--amber-5) pr-1.5 pl-3.5 text-[0.9375rem] whitespace-nowrap font-[600] text-ink">
      <LockIcon className="size-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      {/* beside the steps the lock has room for its words in a wide window only */}
      <span className="max-[88rem]:sr-only">{label}</span>
      <InfoTip about={about}>{children}</InfoTip>
    </p>
  )
}
