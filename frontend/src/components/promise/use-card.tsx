import { ClipboardCheckIcon, LinkIcon, MailIcon, Share2Icon, TextQuoteIcon } from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { askCouncil, citation, promiseUrl } from "@/lib/reuse"

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${what} copied.`)
  } catch {
    toast.error(`Could not copy the ${what.toLowerCase()}: the browser blocked it.`)
  }
}

/** What a reader can do with a promise: take it along, ask about it, or open it where it is worked on. */
export function UseCard({ row, onReview }: { row: WorkspaceRow; onReview: () => void }) {
  const letter = useMeta().data?.council_letter ?? undefined
  return (
    <Card aria-label="Use this" className="print:hidden">
      <CardTitle icon={Share2Icon}>Use this</CardTitle>
      <div className="grid gap-2 *:justify-start">
        <Button onClick={() => void copy(promiseUrl(row), "Link")}>
          <LinkIcon />
          Copy link
        </Button>
        <Button variant="secondary" onClick={() => void copy(citation(row), "Citation")}>
          <TextQuoteIcon />
          Copy citation
        </Button>
        <a href={askCouncil(row, letter)} className={buttonVariants({ variant: "secondary" })}>
          <MailIcon />
          Ask the council
        </a>
        <Button variant="secondary" onClick={onReview}>
          <ClipboardCheckIcon />
          Open in Review
        </Button>
      </div>
    </Card>
  )
}
