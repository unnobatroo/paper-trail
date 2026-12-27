import { useId } from "react"

/** What the API takes. */
const LONGEST_REASON = 500

/** Said before anything that readers of the site will see. */
export const PublicNote = () => <span><b className="font-[640]">This will be public.</b> Anyone can read it on the site.</span>

type Props = { value: string; onChange: (reason: string) => void }

/** Why something already published changes, in the reviewer's words. */
export function PublicReason({ value, onChange }: Props) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-[600]">Why? <span className="font-normal text-muted-foreground">Optional</span></label>
      <textarea
        id={id}
        placeholder="The page is about another district."
        aria-describedby={`${id}-public`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LONGEST_REASON}
        className="field-sizing-content min-h-22 w-full resize-none rounded-lg placeholder:text-muted-foreground bg-background px-4 py-3 focus-visible:outline-[1.5px] focus-visible:outline-(--sand-10)"
      />
      <p id={`${id}-public`} className="flex justify-between gap-4 text-sm">
        <PublicNote />
        <span className="shrink-0 text-muted-foreground tabular-nums">{value.length} of {LONGEST_REASON}</span>
      </p>
    </div>
  )
}
