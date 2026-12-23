import type { ComponentProps } from "react"

import type { Tone } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** Text in a tone's colour (what each colour means: index.css), readable on a card. */
export const TONE_TEXT: Record<Tone, string> = {
  green: "text-success",
  teal: "text-success",
  red: "text-destructive",
  amber: "text-warning",
  blue: "text-info",
  purple: "text-review",
  grey: "text-wait",
}

const TONE_FILL: Record<Tone, string> = {
  green: "bg-success",
  teal: "bg-success",
  red: "bg-destructive",
  amber: "bg-warning",
  blue: "bg-info",
  purple: "bg-review",
  grey: "bg-wait",
}

type ChipProps = ComponentProps<"span"> & {
  /** Colours the words, for something that is a signal and not only a fact. */
  tone?: Tone
  /** Fills the chip with its tone: for the one thing a page is about. */
  solid?: boolean
}

/** A short fact with its icon, on a quiet ground. Long ones wrap instead of running off. */
export function Chip({ tone, solid = false, className, ...props }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7.5 max-w-full items-center gap-2 rounded-md bg-soft px-2.5 py-1 text-sm font-[580] [&>svg]:size-4 [&>svg]:shrink-0",
        tone && !solid && TONE_TEXT[tone],
        tone && solid && [TONE_FILL[tone], "text-background forced-colors:border"],
        className,
      )}
      {...props}
    />
  )
}
