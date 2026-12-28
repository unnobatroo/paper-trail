import { useState } from "react"
import { DownloadIcon } from "lucide-react"

import { Caution } from "@/components/evidence-bits"
import { Button } from "@/components/ui/button"
import type { Topic } from "@/lib/filters"
import type { CityPromise } from "@/lib/promises"
import { download, promisesCsv } from "@/lib/reuse"

type Props = {
  promises: CityPromise[]
  topics: Topic[]
  /** How it looks among links, where it says more: it isn't beside the list. */
  link?: string
}

/** Gives the reader the promises as a table. What makes the table is loaded for it, and says so when it doesn't arrive. */
export function DownloadCsv({ promises, topics, link }: Props) {
  const [failed, setFailed] = useState(false)
  const make = async () => {
    setFailed(false)
    try {
      download("paper-trail.csv", await promisesCsv(promises.map((p) => p.row), topics), "text/csv")
    } catch {
      setFailed(true)
    }
  }
  const problem = failed && <Caution role="alert">Not downloaded. Check your connection and try again.</Caution>
  if (link) return <><button type="button" className={link} onClick={() => void make()}>Download CSV</button>{problem}</>
  return (
    <div className="-mr-3.5 grid justify-items-end gap-1 ml-auto">
      <Button variant="ghost" aria-label="Download CSV" className="text-base font-medium pointer-coarse:h-11" onClick={() => void make()}>
        <DownloadIcon aria-hidden="true" />
        {/* one line with the count and the login on the smallest phones */}
        <span><span className="max-[24rem]:hidden">Download </span>CSV</span>
      </Button>
      {problem}
    </div>
  )
}
