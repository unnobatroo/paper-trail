import type { CSSProperties } from "react"

import { useMeta } from "@/api/hooks"
import { NO_TOPIC, topicOf } from "@/lib/filters"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Props = {
  code: string
  /** Only its icon shows: always, or where the window is narrow. */
  small?: "always" | "narrow"
  /** Beside other facts: its icon and name only. For where no coloured group in view says it already. */
  plain?: boolean
  className?: string
}

/** The topic a promise belongs to, in a breath of its colour. Nothing where the API knows no topics. */
export function TopicTag({ code, small, plain, className }: Props) {
  const topic = topicOf(code, useMeta().data?.topics ?? [])
  if (!topic) return null
  const { icon: Icon, color } = topicLook(code)
  return (
    <span title={small && topic.label} style={{ "--note": color } as CSSProperties} className={cn("flex items-center gap-1.75 text-sm", !plain && "h-8 rounded-full px-3 font-semibold", !plain && (code === NO_TOPIC.code ? "bg-soft" : "note-tint"), small === "always" && "px-2", small === "narrow" && "narrow:px-2", className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn(small === "always" && "sr-only", small === "narrow" && "narrow:sr-only")}>{topic.label}</span>
    </span>
  )
}
