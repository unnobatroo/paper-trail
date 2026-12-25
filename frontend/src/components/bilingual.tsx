import type { ComponentProps } from "react"
import { SparklesIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { usePrefs } from "@/lib/prefs"

/** Words from the strategy or its sources, marked with their language so a screen reader pronounces them right. */
export function SourceText(props: ComponentProps<"span">) {
  const meta = useMeta()
  return <span lang={meta.data?.language_code || undefined} {...props} />
}

/** The original text and its plain-English reading aid, the English always labelled as AI-written. */
export function Bilingual({ text, en }: { text: string; en?: string | null }) {
  const { lang } = usePrefs()
  // no English yet: the original on its own, without a note under every title saying so
  if (lang === "orig" || !en) return <SourceText>{text}</SourceText>
  return (
    <span className="flex flex-col gap-1">
      <span>
        {en}{" "}
        <span title="Written by the model, a reading aid" className="inline-block rounded-sm bg-soft px-1.5 align-middle text-xs font-semibold tracking-normal text-muted-foreground">AI</span>
      </span>
      <span className="text-base font-normal tracking-normal text-muted-foreground">
        <span className="sr-only">Original: </span>
        <SourceText>{text}</SourceText>
      </span>
    </span>
  )
}

/** The model's plain-English take on an item. It only suggests; the reviewer decides. */
export function ModelNote({ note }: { note?: Schemas["Note"] | null }) {
  if (!note) return null
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold" title={`Written by ${note.author}. A suggestion only, you decide.`}>
        <SparklesIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        AI suggests: {note.suggestion}
        <span className="sr-only">. Written by {note.author}. A suggestion only, you decide.</span>
      </h3>
      <p>{note.summary_en}</p>
      {note.reason_en && <p className="text-sm text-muted-foreground">{note.reason_en}</p>}
    </div>
  )
}
