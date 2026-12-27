import { useMeta } from "@/api/hooks"
import { Mascot } from "@/components/site/mascot"
import { MovementChoice } from "@/components/site/movement-choice"
import { SiteLink } from "@/components/site/site-link"
import { ThemeChoice } from "@/components/site/theme-choice"
import { ABOUT, CHANGED, HOW, PROMISES, REVIEW } from "@/lib/address"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

const SOURCE_CODE = "https://github.com/unnobatroo/paper-trail"
const LINK = "flex min-h-8 w-fit items-center text-foreground/80 underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
const ROOMY = "narrow:group-has-data-one-screen/site:hidden"

const LINKS = [
  { to: PROMISES, label: NAMES.list },
  { to: CHANGED, label: NAMES.changed },
  { to: HOW, label: NAMES.how },
  { to: ABOUT, label: NAMES.about },
  { to: REVIEW, label: NAMES.review },
]

/** The bottom of the public pages: who this is, where to go, and how the site looks. On a phone, a page that fits one screen only gets the first. */
export function SiteFooter() {
  return (
    <footer className="relative z-6 border-t bg-background group-has-data-loading/site:hidden print:hidden">
      <div className="mx-auto flex max-w-[75rem] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-3 narrow:px-4.5">
        <div className="flex items-center gap-3">
          <Mascot size={36} />
          <p className="text-lg leading-[1.15] font-[680] tracking-[-0.04em]">
            Paper Trail
            <small className="block max-lg:hidden text-sm font-medium tracking-[-0.01em] text-muted-foreground">Independent and open source.</small>
          </p>
        </div>
        <nav aria-label="Footer" className={cn("max-[58rem]:order-last max-[58rem]:basis-full", ROOMY)}>
          <ul className="flex flex-wrap gap-x-5">
            {LINKS.map(({ to, label }) => <li key={to}><SiteLink to={to} className={LINK}>{label}</SiteLink></li>)}
            <li><a href={SOURCE_CODE} className={LINK}>Source code</a></li>
          </ul>
        </nav>
        <div role="group" aria-label="Display" className={cn("flex gap-2", ROOMY)}>
          <ThemeChoice />
          <MovementChoice />
        </div>
      </div>
    </footer>
  )
}

/** The same in one line, for the review: it fits one screen and has no room below. Where it scrolls it has the whole footer. */
export function SlimFooter() {
  const deployment = useMeta().data?.deployment
  return (
    <>
      <footer className="flex shrink-0 items-center gap-x-5 px-7 pb-1.5 text-sm text-muted-foreground compact:hidden print:hidden">
        <p>Independent and open source.</p>
        {deployment && <p>{deployment}</p>}
        <a href={SOURCE_CODE} className="ml-auto flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">Source code</a>
      </footer>
      <div className="mt-8 hidden compact:block"><SiteFooter /></div>
    </>
  )
}
