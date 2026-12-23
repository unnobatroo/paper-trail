import { useId } from "react"

/** What the API takes. */
const LONGEST_REASON = 500

/** Said before anything that readers of the site will see. */
export const PublicNote = () => <span><b className="font-[640]">This will be public.</b> Anyone can read it under What changed and on the promise’s page.</span>

type Props = { value: string; onChange: (reason: string) => void }

/** Why something already published changes, in the reviewer's words. */
export function PublicReason({ value, onChange }: Props) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-[600]">Why? <span className="font-normal text-muted-foreground">Optional</span></label>
      <textarea
        id={id}
        aria-describedby={`${id}-public`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LONGEST_REASON}
        className="field-sizing-content min-h-22 w-full resize-none rounded-[0.625rem] bg-background px-4 py-3 outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring"
      />
      <p id={`${id}-public`} className="flex justify-between gap-4 text-sm">
        <PublicNote />
        <span className="shrink-0 text-muted-foreground tabular-nums">{value.length} of {LONGEST_REASON}</span>
      </p>
    </div>
  )
}
