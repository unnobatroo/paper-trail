import type { ReactNode } from "react"
import { LockIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { useCanReview } from "@/lib/can-review"
import { usePrefs } from "@/lib/prefs"
import { cn } from "@/lib/utils"

/** What can't be changed in this step, and why. It stands in the header, whose other parts keep their width, so it is always at the same place. */
export function ReadOnly({ stage }: { stage: string }) {
  const canReview = useCanReview()
  const { data: known, isLoading: asking } = useMeta()
  const { reviewKey } = usePrefs()
  // a visitor without a key most likely needs one: the note has its room before the server has said so
  if (known ? !canReview : asking && !reviewKey) {
    return <Locked unseen={!known} label="Read-only: deciding needs a review key" about="Read-only">You can browse everything. If you have the key, add it in Settings.</Locked>
  }
  if (known?.sources_only && !["readers", "review", "done"].includes(stage)) {
    return <Locked label="Here you can only decide on sources" about="What this site can save">Promises are confirmed, and evidence is searched for, before the data is published. On this site you judge sources, correct them and mark promises as done.</Locked>
  }
  return null
}

/** Unseen, it only keeps its room. */
function Locked({ label, about, unseen = false, children }: { label: string; about: string; unseen?: boolean; children: ReactNode }) {
  return (
    <p role="note" inert={unseen} className={cn("light flex h-10 items-center gap-2 rounded-full bg-(--amber-5) pr-1.5 pl-4 text-base font-[600] text-ink", unseen && "invisible")}>
      <LockIcon className="size-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      {label}
      <InfoTip about={about}>{children}</InfoTip>
    </p>
  )
}
