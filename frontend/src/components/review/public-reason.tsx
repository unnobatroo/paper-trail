import type { ReactNode } from "react"

/** What the API takes. */
const LONGEST_REASON = 500

/** The last row of a card that changes the site: who will see it, said before anything is saved, and its buttons. */
export function PublicRow({ id, left, children }: { id?: string; /** How many letters there is still room for. */ left?: number; children: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-2 narrow:flex-wrap">
      <p id={id} className="mr-auto text-sm leading-tight narrow:w-full text-muted-foreground">Public on the site{left !== undefined && left <= 50 && <span className="block tabular-nums">{left} letters left</span>}</p>
      {children}
    </div>
  )
}

type Props = { id: string; value: string; onChange: (reason: string) => void; children: ReactNode }

/** Why something already published changes, in the reviewer's words, and the buttons that save it. */
export function PublicReason({ id, value, onChange, children }: Props) {
  return (
    <>
      <textarea
        aria-label="Why? Optional"
        placeholder="Why? (optional)"
        aria-describedby={id}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LONGEST_REASON}
        className="writing-line"
      />
      <PublicRow id={id} left={LONGEST_REASON - value.length}>{children}</PublicRow>
    </>
  )
}
