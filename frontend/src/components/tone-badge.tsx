import type { ComponentProps } from "react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { Tone } from "@/lib/labels"

// a tone is a meaning (see the signal table in index.css), and each meaning has one colour
const SIGNAL: Record<Tone, "success" | "destructive" | "warning" | "info" | "review" | "muted"> = {
  green: "success",
  teal: "success",
  red: "destructive",
  amber: "warning",
  blue: "info",
  purple: "review",
  grey: "muted",
}

/** Text in a tone's colour, readable on the page (4.5:1 or better). */
export const TONE_INK: Record<Tone, string> = {
  green: "text-success-ink",
  teal: "text-success-ink",
  red: "text-destructive-ink",
  amber: "text-warning-ink",
  blue: "text-info-ink",
  purple: "text-review-ink",
  grey: "text-muted-foreground",
}

/** A dot in a tone's colour: the signal at a glance, always beside a word that says it. */
export const TONE_DOT: Record<Tone, string> = {
  green: "bg-success",
  teal: "bg-success",
  red: "bg-destructive",
  amber: "bg-warning",
  blue: "bg-info",
  purple: "bg-review",
  grey: "bg-muted-foreground/50",
}

const OUTLINE: Record<(typeof SIGNAL)[Tone], string> = {
  success: "border-success/35 bg-success/8",
  destructive: "border-destructive/35 bg-destructive/8",
  warning: "border-warning/45 bg-warning/10",
  info: "border-info/35 bg-info/8",
  review: "border-review/35 bg-review/8",
  muted: "border-border bg-transparent",
}

/** A small label in its tone's colour; `title` shows as a native tooltip. */
export function ToneBadge({ tone = "grey", className, ...props }: { tone?: Tone } & ComponentProps<typeof Badge>) {
  return <Badge variant="outline" className={cn(OUTLINE[SIGNAL[tone]], TONE_INK[tone], className)} {...props} />
}

/** The dot on its own, for a list of choices or a tab. */
export function ToneDot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden="true" className={cn("keep-color inline-block size-2 shrink-0 rounded-full", TONE_DOT[tone], className)} />
}
