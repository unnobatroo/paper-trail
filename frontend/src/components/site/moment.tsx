import type { ReactNode } from "react"
import { RotateCwIcon } from "lucide-react"

import { Highlight } from "@/components/site/highlight"
import { Button } from "@/components/ui/button"

type Props = {
  title: ReactNode
  text: string
  role?: "status" | "alert"
  /** The footer waits until the page is there. */
  loading?: boolean
  children: ReactNode
}

/** A whole page for when there is no page to show. It fills what the header and footer leave. */
function Moment({ title, text, role, loading, children }: Props) {
  return (
    <div role={role} data-one-screen="" data-loading={loading} className="grid grid-cols-1 content-center justify-items-center gap-3 px-6 pt-16 pb-6 text-center">
      <h1 tabIndex={-1} className="page-title">{title}</h1>
      <p className="text-xl text-foreground/80">{text}</p>
      {children}
    </div>
  )
}

export function Loading() {
  return (
    <Moment role="status" loading title="Loading" text="One moment.">
      <span aria-hidden="true" className="mt-2 h-3.5 w-45 overflow-clip rounded-full bg-soft">
        <i className="block size-full origin-left animate-stroke rounded-full bg-mark" />
      </span>
    </Moment>
  )
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <Moment role="alert" title={<>We couldn’t <Highlight>load this</Highlight></>} text="The server didn’t answer.">
      <Button size="pill" className="mt-3.5" onClick={onRetry}><RotateCwIcon aria-hidden="true" />Try again</Button>
    </Moment>
  )
}
