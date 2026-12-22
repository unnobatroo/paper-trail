import type { LucideIcon } from "lucide-react"

import { InfoTip } from "@/components/info-tip"
import { TONE_INK } from "@/components/tone-badge"
import type { Tone } from "@/lib/labels"
import { cn } from "@/lib/utils"

type PickProps = {
  icon: LucideIcon
  tone: Tone
  label: string
  hint: string
  active: boolean
  disabled: boolean
  onPick: () => void
  /** Its count, at the end of the line. */
  children: React.ReactNode
}

/** A line that narrows the list below to what it counts; pressed again, it lets go. */
export function Pick({ icon: Icon, tone, label, hint, active, disabled, onPick, children }: PickProps) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled={disabled}
        aria-pressed={active}
        onClick={onPick}
        className="grid w-full grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-x-3 rounded-md px-2 py-1.5 text-left pointer-coarse:min-h-11 transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 aria-pressed:bg-foreground/8"
      >
        <Icon aria-hidden="true" className={cn("size-4", TONE_INK[tone])} />
        <span className="type-body font-medium">{label}</span>
        <span className="type-body type-num">{children}</span>
      </button>
      <InfoTip about={label}>{hint}.</InfoTip>
    </div>
  )
}
