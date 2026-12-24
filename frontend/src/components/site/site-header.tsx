import { useRef, useState, type MouseEvent } from "react"
import { MenuIcon } from "lucide-react"

import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CHANGED, HOME, HOW, PROMISES, REVIEW } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"
import { cn } from "@/lib/utils"

const LINK = "whitespace-nowrap inline-flex min-h-11 items-center text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground"
const ITEM = "flex min-h-11 items-center rounded-md px-2.5 text-base hover:bg-ink/8 focus-visible:-outline-offset-2 aria-[current=page]:font-[680]"

type Props = {
  /** It stays at the top, over what scrolls under it. */
  fixed: boolean
  /** The page it stands on. */
  view: string
}

/** The top of every public page. A phone has room for the first link; a button opens the rest there. */
export function SiteHeader({ fixed, view }: Props) {
  const canReview = useCanReview()
  const [open, setOpen] = useState(false)
  const leaving = useRef(false)
  /** A link was followed here, and not to a new tab. */
  const leave = (e: MouseEvent) => {
    if (!e.defaultPrevented) return
    leaving.current = !(e.target as Element).closest("[aria-current]")
    setOpen(false)
  }
  const links = [
    { to: CHANGED, label: "What changed", here: view === "changed" },
    { to: HOW, label: "How it works", here: view === "how" },
  ]
  return (
    <header
      className={cn(
        "pointer-events-none inset-x-0 top-0 z-20 flex h-15 items-center justify-between gap-4 px-6 *:pointer-events-auto narrow:px-4 print:hidden",
        fixed ? "fixed bg-linear-to-b from-background from-72% to-background/0" : "absolute",
      )}
    >
      <SiteLink to={HOME} className="flex min-h-11 items-center gap-2.25 text-lg font-bold whitespace-nowrap tracking-[-0.035em]">
        <Mascot size={26} />
        {/* the smallest phones have room for the character only */}
        <span className="max-[23.4rem]:sr-only">Paper Trail</span>
      </SiteLink>
      <nav aria-label="Main" className="flex gap-6.5 text-[0.9375rem] narrow:gap-4.5">
        <SiteLink to={PROMISES} aria-current={view === "list" ? "page" : view === "promise" ? "true" : undefined} className={LINK}>All promises</SiteLink>
        {links.map(({ to, label, here }) => <SiteLink key={to} to={to} aria-current={here ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{label}</SiteLink>)}
        {canReview && <a href={REVIEW} className={cn(LINK, "max-md:hidden")}>Review</a>}
        <Popover open={open} onOpenChange={(to) => { leaving.current = false; setOpen(to) }}>
          <PopoverTrigger render={<Button variant="ghost" />} aria-haspopup={undefined} className="-mr-2 h-11 px-2 text-[0.9375rem] font-medium text-muted-foreground md:hidden">
            <MenuIcon aria-hidden="true" />
            Menu
          </PopoverTrigger>
          {/* a list of links, not a menu or a dialog. a link leads to the next page's heading, and the focus with it: closing must not take it back */}
          <PopoverContent render={<nav />} role="navigation" aria-label="More pages" align="end" className="w-48 p-1.5" finalFocus={() => !leaving.current}>
            <ul onClick={leave}>
              {links.map(({ to, label, here }) => <li key={to}><SiteLink to={to} aria-current={here ? "page" : undefined} className={ITEM}>{label}</SiteLink></li>)}
              {canReview && <li><a href={REVIEW} className={ITEM}>Review</a></li>}
            </ul>
          </PopoverContent>
        </Popover>
      </nav>
    </header>
  )
}
