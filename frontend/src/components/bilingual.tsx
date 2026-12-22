import type { ComponentProps } from "react"
import { SparklesIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { ToneBadge } from "@/components/tone-badge"
import { Card } from "@/components/ui/card"
import { usePrefs } from "@/lib/prefs"

/** Words from the strategy or its sources, marked with their language so a screen reader pronounces them right. */
export function SourceText(props: ComponentProps<"span">) {
  const meta = useMeta()
  return <span lang={meta.data?.language_code || undefined} {...props} />
}

/** The original text and its plain-English reading aid, the English always labelled as AI-written. */
export function Bilingual({ text, en, className }: { text: string; en?: string | null; className?: string }) {
  const { lang } = usePrefs()
  // no English yet: the original on its own, without a note under every title saying so
  if (lang === "orig" || !en) return <SourceText className={className}>{text}</SourceText>
  return (
    <span className="flex flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={className}>{en}</span>
        <ToneBadge title="Written by the model, a reading aid">AI</ToneBadge>
      </span>
      <span className="type-secondary font-normal">
        <span className="sr-only">Original: </span>
        <SourceText>{text}</SourceText>
      </span>
    </span>
  )
}

/** The model's plain-English take on an item. It only suggests; the reviewer decides. */
export function NoteCard({ note }: { note?: Schemas["Note"] | null }) {
  if (!note) return null
  return (
    <Card className="gap-1.5">
      <h3 className="type-label flex items-center gap-1.5" title={`Written by ${note.author}. A suggestion only, you decide.`}>
        <SparklesIcon className="size-3.5 shrink-0" aria-hidden="true" />
        AI suggests: {note.suggestion}
        <span className="sr-only">. Written by {note.author}. A suggestion only, you decide.</span>
      </h3>
      <p className="type-body">{note.summary_en}</p>
      {note.reason_en && <p className="type-secondary">{note.reason_en}</p>}
    </Card>
  )
}
