import { useRef, useState, type ReactNode } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { HistoryIcon, IdCardIcon, LayoutListIcon, MenuIcon, RouteIcon } from "lucide-react"
import { useLocation } from "react-router"

import { Marker } from "@/components/site/marker"
import { Mascot } from "@/components/site/mascot"
import { Glass } from "@/components/glass"
import { MovementChoice } from "@/components/site/movement-choice"
import { SiteLink } from "@/components/site/site-link"
import { ThemeChoice } from "@/components/site/theme-choice"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ABOUT, CHANGED, HOME, HOW, PROMISES } from "@/lib/address"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

const LINK = "relative whitespace-nowrap inline-flex min-h-11 items-center gap-1.75 [&_svg]:size-4 max-md:[&_svg]:hidden px-3.25 narrow:px-2.5 text-foreground/80 transition-colors hover:text-foreground aria-[current]:text-foreground"
const ITEM = "flex w-full menu-line items-center gap-2.5 [&_svg]:size-4 [&_svg]:shrink-0 hover:bg-foreground/5 focus-visible:-outline-offset-2 aria-[current]:chosen aria-[current]:font-semibold"

/** The page you are on, or the one it belongs to. */
const Here = () => <Marker of="page" className="inset-y-1.25" />

type Props = {
  /** It always stays at the top: over the page, or in room of its own above it. */
  place: "fixed" | "sticky"
  /** The page it stands on. */
  view: string
  /** A button beside the name that says what this is. */
  about?: ReactNode
  /** What the review has instead of the links: the way to the other pages is its way back to the list. */
  tools?: ReactNode
  /** The review's steps, before the tools; on a phone in a second row. */
  steps?: ReactNode
}

/** The top of every page. A phone has room for the first link; a button opens the rest there. */
export function SiteHeader({ place, view, about, tools, steps }: Props) {
  const { key, pathname } = useLocation()
  /** The visit each was opened on. */
  const [open, setOpen] = useState<string | null>(null)
  const openedOn = useRef(pathname)
  const nav = useRef<HTMLElement>(null)
  /** Every link has its place in the bar. */
  const spread = useMediaQuery("(min-width: 48rem)")
  // the visitor went on, or every link has its place again and the button is gone
  if (open !== null && (open !== key || spread)) setOpen(null)
  /** One promise belongs to the list. */
  const listed = view === "list" ? "page" : view === "promise" ? "true" : undefined
  /** Its pill has a place only where the links have one. */
  const marked = (here: boolean) => here && spread && <Here />
  const links = [
    { to: CHANGED, label: NAMES.changed, icon: <HistoryIcon aria-hidden="true" />, here: view === "changed" },
    { to: HOW, label: NAMES.how, icon: <RouteIcon aria-hidden="true" />, here: view === "how" },
    { to: ABOUT, label: NAMES.about, icon: <IdCardIcon aria-hidden="true" />, here: view === "about" },
  ]
  return (
    <header
      className={cn(
        "pointer-events-none inset-x-0 top-0 z-20 flex items-start justify-end gap-x-2 gap-y-2 site-edges pt-2.5 *:pointer-events-auto print:hidden",
        steps && "compact:flex-wrap",
        place,
      )}
    >
      <div className="relative isolate mr-auto flex items-center rounded-full">
        <Glass radius={22} frosted />
        <SiteLink to={HOME} className={cn("flex min-h-11 items-center gap-2.25 rounded-full pl-3 text-lg narrow:pl-2.5 font-bold whitespace-nowrap tracking-[-0.035em]", about ? "pr-1.5" : "pr-4.5 narrow:pr-3.5")}>
          <Mascot size={26} />
          {/* the smallest phones have room for the character only */}
          <span className={tools ? "max-[24.4rem]:sr-only" : "max-[23.4rem]:sr-only"}>Paper Trail</span>
        </SiteLink>
        {about && <div className="flex pr-1">{about}</div>}
      </div>
      {steps && <div className="flex min-w-0 flex-1 justify-end compact:order-last compact:basis-3/5 compact:justify-start">{steps}</div>}
      {tools && (
        <div className="relative isolate flex min-h-11 items-center gap-0.5 rounded-full px-1.5">
          <Glass radius={22} frosted />
          {tools}
        </div>
      )}
      {!tools && (
        <nav ref={nav} aria-label="Main" className="relative isolate flex rounded-full px-1.25 text-base">
          <Glass radius={22} frosted />
          <SiteLink to={PROMISES} aria-current={listed} className={LINK}>{listed && <Here />}<LayoutListIcon aria-hidden="true" />{NAMES.list}</SiteLink>
          {links.map(({ to, label, icon, here }) => <SiteLink key={to} to={to} aria-current={here ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{marked(here)}{icon}{label}</SiteLink>)}
          <Popover open={open !== null} onOpenChange={(to) => { openedOn.current = pathname; setOpen(to ? key : null) }}>
            <PopoverTrigger render={<Button variant="ghost" />} aria-haspopup={undefined} className="h-11 px-2 text-base font-medium text-foreground/80 md:hidden">
              <MenuIcon aria-hidden="true" />
              Menu
            </PopoverTrigger>
            {/* a list of links, not a menu or a dialog. on another page the heading has the focus: closing must not take it back */}
            <PopoverContent look="glass" render={<nav />} role="navigation" aria-label="More pages" align="end" className="w-60" finalFocus={() => (spread ? nav.current!.querySelector("a") : openedOn.current === pathname)}>
              <ul className="grid gap-0.5">
                {links.map(({ to, label, icon, here }) => <li key={to}><SiteLink to={to} aria-current={here ? "page" : undefined} className={ITEM}>{icon}{label}</SiteLink></li>)}
              </ul>
              <div role="group" aria-label="Display" className="mt-1.5 flex justify-between gap-2 border-t px-1.5 pt-3 pb-1.5"><ThemeChoice /><MovementChoice /></div>
            </PopoverContent>
          </Popover>
        </nav>
      )}
    </header>
  )
}
