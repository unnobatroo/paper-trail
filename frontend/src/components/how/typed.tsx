import { useEffect, useState } from "react"

import { SourceText } from "@/components/bilingual"

const PER_LETTER = 22 // ms

/** Words being typed, letter by letter. */
export function Typed({ text, on, still }: { text: string; on: boolean; still: boolean }) {
  const [typed, setTyped] = useState(0)
  useEffect(() => {
    if (!on) return setTyped(0)
    const timer = setInterval(() => setTyped((n) => Math.min(text.length, n + 1)), PER_LETTER)
    return () => clearInterval(timer)
  }, [on, text])
  return <SourceText className="truncate">{still ? text : text.slice(0, typed)}</SourceText>
}
