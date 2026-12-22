import { ClipboardCheckIcon, LinkIcon, Share2Icon } from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { commitmentPath } from "@/lib/in-app"

/** What a reader can do with a promise: take its link along, or open it where it is worked on. */
export function UseCard({ row, onReview }: { row: WorkspaceRow; onReview: () => void }) {
  // built from the row alone, so whatever else the address holds stays out of the link
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(new URL(commitmentPath(row.id), window.location.href).href)
      toast.success("Link copied.")
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar instead.")
    }
  }
  return (
    <Card aria-label="Use this" className="print:hidden">
      <CardTitle icon={Share2Icon}>Use this</CardTitle>
      <div className="grid gap-2 *:justify-start">
        <Button onClick={() => void copyLink()}>
          <LinkIcon />
          Copy link
        </Button>
        <Button variant="secondary" onClick={onReview}>
          <ClipboardCheckIcon />
          Open in Review
        </Button>
      </div>
    </Card>
  )
}
