import type { ComponentProps } from "react"

import type { Tone } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** Text in a tone's colour (what each colour means: index.css), readable on a card. */
export const TONE_TEXT: Record<Tone, string> = {
  green: "text-success",
  red: "text-destructive",
  amber: "text-warning",
  blue: "text-info",
  purple: "text-review",
  grey: "text-wait",
}

type ChipProps = ComponentProps<"span"> & {
  /** Colours the words, for something that is a signal and not only a fact. */
  tone?: Tone
}

/** A short fact with its icon, on a quiet ground. Long ones wrap instead of running off. */
export function Chip({ tone, className, ...props }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7.5 max-w-full items-center gap-2 rounded-pill bg-soft px-3 py-1 text-sm font-semibold [&>svg]:size-4 [&>svg]:shrink-0",
        tone && TONE_TEXT[tone],
        className,
      )}
      {...props}
    />
  )
}
