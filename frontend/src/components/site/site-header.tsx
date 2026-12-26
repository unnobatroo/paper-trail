import { useRef, useState } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { MenuIcon } from "lucide-react"
import { useLocation } from "react-router"

import { Mascot } from "@/components/site/mascot"
import { Glass } from "@/components/glass"
import { SiteLink } from "@/components/site/site-link"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ABOUT, CHANGED, HOME, HOW, PROMISES, REVIEW } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"
import { cn } from "@/lib/utils"

const LINK = "whitespace-nowrap inline-flex min-h-11 items-center text-foreground/80 transition-colors hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:underline decoration-2 underline-offset-6"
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
  const { key, pathname } = useLocation()
  /** The visit it was opened on. */
  const [open, setOpen] = useState<string | null>(null)
  const openedOn = useRef(pathname)
  const nav = useRef<HTMLElement>(null)
  const roomy = useMediaQuery("(min-width: 48rem)")
  // the visitor went on, or every link has its place again and the button is gone
  if (open !== null && (open !== key || roomy)) setOpen(null)
  const links = [
    { to: CHANGED, label: "What changed", here: view === "changed" },
    { to: HOW, label: "How it works", here: view === "how" },
    { to: ABOUT, label: "About", here: view === "about" },
  ]
  return (
    <header
      className={cn(
        "pointer-events-none inset-x-0 top-0 z-20 flex items-start justify-between gap-x-2 px-4.5 pt-2.5 *:pointer-events-auto narrow:px-2.5 print:hidden",
        // words that pass between the pieces of glass fade out
        fixed ? "fixed before:absolute before:inset-x-0 before:top-0 before:-z-1 before:h-22 before:bg-linear-to-b before:from-background/90 before:from-45% before:to-background/0" : "absolute",
      )}
    >
      <SiteLink to={HOME} className="relative isolate flex min-h-11 items-center gap-2.25 rounded-full pr-4.5 pl-3 text-lg narrow:pr-3.5 narrow:pl-2.5 font-bold whitespace-nowrap tracking-[-0.035em]">
        <Glass radius={22} />
        <Mascot size={26} />
        {/* the smallest phones have room for the character only */}
        <span className="max-[23.4rem]:sr-only">Paper Trail</span>
      </SiteLink>
      <nav ref={nav} aria-label="Main" className="relative isolate flex gap-x-6.5 rounded-full px-5 narrow:px-4 text-[0.9375rem] narrow:gap-x-3">
        <Glass radius={22} />
        <SiteLink to={PROMISES} aria-current={view === "list" ? "page" : view === "promise" ? "true" : undefined} className={LINK}>All promises</SiteLink>
        {links.map(({ to, label, here }) => <SiteLink key={to} to={to} aria-current={here ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{label}</SiteLink>)}
        {canReview && <a href={REVIEW} className={cn(LINK, "max-md:hidden")}>Review</a>}
        <Popover open={open !== null} onOpenChange={(to) => { openedOn.current = pathname; setOpen(to ? key : null) }}>
          <PopoverTrigger render={<Button variant="ghost" />} aria-haspopup={undefined} className="-mr-2 h-11 px-2 text-[0.9375rem] font-medium text-foreground/80 md:hidden">
            <MenuIcon aria-hidden="true" />
            Menu
          </PopoverTrigger>
          {/* a list of links, not a menu or a dialog. on another page the heading has the focus: closing must not take it back */}
          <PopoverContent render={<nav />} role="navigation" aria-label="More pages" align="end" className="w-48 p-1.5" finalFocus={() => (roomy ? nav.current!.querySelector("a") : openedOn.current === pathname)}>
            <ul>
              {links.map(({ to, label, here }) => <li key={to}><SiteLink to={to} aria-current={here ? "page" : undefined} className={ITEM}>{label}</SiteLink></li>)}
              {canReview && <li><a href={REVIEW} className={ITEM}>Review</a></li>}
            </ul>
          </PopoverContent>
        </Popover>
      </nav>
    </header>
  )
}
