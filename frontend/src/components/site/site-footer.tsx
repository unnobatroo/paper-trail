import { useMeta } from "@/api/hooks"
import { DownloadCsv } from "@/components/list/download-csv"
import { Mascot } from "@/components/site/mascot"
import { MovementChoice } from "@/components/site/movement-choice"
import { ThemeChoice } from "@/components/site/theme-choice"
import { FEED } from "@/lib/address"
import type { CityPromise } from "@/lib/promises"
import { cn } from "@/lib/utils"

const SOURCE_CODE = "https://github.com/unnobatroo/paper-trail"
const LINK = "flex min-h-8 w-fit items-center text-foreground/80 underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
const ROOMY = "narrow:group-has-data-one-screen/site:hidden"

const LINKS = [
  { to: SOURCE_CODE, label: "Source code" },
  { to: `${SOURCE_CODE}/issues/new`, label: "Report a problem" },
  { to: FEED, label: "Follow the feed" },
  { to: `${SOURCE_CODE}/blob/main/LICENSE`, label: "Licence" },
]

/** The bottom of the public pages: who this is, what the menu bar has no place for, and how the site looks. Its edges are those of the menu bar, its links in the middle. On a phone, a page that fits one screen only gets the first. */
export function SiteFooter({ promises }: { promises?: CityPromise[] }) {
  const topics = useMeta().data?.topics ?? []
  return (
    <footer className="relative z-6 border-t bg-background group-has-data-loading/site:hidden print:hidden">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 gap-y-1.5 px-4.5 py-3 max-[58rem]:grid-cols-[1fr_auto] narrow:px-2.5">
        <div className="flex items-center gap-3">
          <Mascot size={36} />
          <p className="text-lg leading-tight font-bold tracking-[-0.04em]">
            Paper Trail
            <small className="block max-lg:hidden text-sm font-medium tracking-[-0.01em] text-muted-foreground">Independent and open source.</small>
          </p>
        </div>
        <nav aria-label="Footer" className={cn("max-[58rem]:order-last max-[58rem]:col-span-2", ROOMY)}>
          <ul className="flex flex-wrap justify-center gap-x-5">
            {LINKS.map(({ to, label }) => <li key={to}><a href={to} className={LINK}>{label}</a></li>)}
            {!!promises?.length && <li><DownloadCsv promises={promises} topics={topics} link={LINK} /></li>}
          </ul>
        </nav>
        <div role="group" aria-label="Display" className={cn("flex justify-end gap-2", ROOMY)}>
          <ThemeChoice />
          <MovementChoice />
        </div>
      </div>
    </footer>
  )
}
