import { SourceText } from "@/components/bilingual"
import { fromAWord, paragraphsOf, readableQuote, toAWord } from "@/lib/labels"
import { penOf } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Props = {
  children: string
  /** Under the marker: the strategy's own words, as they are marked on its page. */
  marked?: boolean
  /** The topic whose marker it is. */
  topic?: string | null
  className?: string
}

/** Words copied from a source as they stand there, in the source typeface. */
export const Quote = ({ children, marked = false, topic, className }: Props) => (
  <blockquote className={cn("type-source max-w-[min(75ch,100%)] space-y-[0.6em] wrap-anywhere", className)}>
    {marked ? <SourceText style={penOf(topic)} className="light marked">{readableQuote(children)}</SourceText> : paragraphsOf(toAWord(fromAWord(children))).map((p, i) => <p key={i}><SourceText>{p}</SourceText></p>)}
  </blockquote>
)
