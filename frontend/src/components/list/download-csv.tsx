import { useState } from "react"
import { DownloadIcon } from "lucide-react"

import { Caution } from "@/components/evidence-bits"
import { Button } from "@/components/ui/button"
import type { Topic } from "@/lib/filters"
import type { CityPromise } from "@/lib/promises"
import { download, promisesCsv } from "@/lib/reuse"

/** Gives the reader the promises as a table. What makes the table is loaded for it, and says so when it doesn't arrive. */
export function DownloadCsv({ promises, topics }: { promises: CityPromise[]; topics: Topic[] }) {
  const [failed, setFailed] = useState(false)
  const make = async () => {
    setFailed(false)
    try {
      download("paper-trail.csv", await promisesCsv(promises.map((p) => p.row), topics), "text/csv")
    } catch {
      setFailed(true)
    }
  }
  return (
    <div className="ml-auto grid justify-items-end gap-1">
      <Button variant="ghost" className="text-[0.9375rem] font-medium pointer-coarse:h-11" onClick={() => void make()}>
        <DownloadIcon aria-hidden="true" />
        Download CSV
      </Button>
      {failed && <Caution role="alert">That didn’t download. Check your connection and try again.</Caution>}
    </div>
  )
}
