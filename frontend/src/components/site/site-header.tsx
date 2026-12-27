import { useRef, useState, type ReactNode } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { HistoryIcon, IdCardIcon, LayoutListIcon, LogInIcon, LogOutIcon, MenuIcon, RouteIcon } from "lucide-react"
import { Link, useLocation } from "react-router"

import { Marker } from "@/components/site/marker"
import { Mascot } from "@/components/site/mascot"
import { Glass } from "@/components/glass"
import { MovementChoice } from "@/components/site/movement-choice"
import { SiteLink } from "@/components/site/site-link"
import { ThemeChoice } from "@/components/site/theme-choice"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ABOUT, CHANGED, HOME, HOW, LOGIN, PROMISES, type LoginState } from "@/lib/address"
import { useLogin } from "@/lib/can-review"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

const LINK = "relative whitespace-nowrap inline-flex min-h-11 items-center px-3.25 narrow:px-2.5 text-foreground/80 transition-colors hover:text-foreground aria-[current]:text-foreground"
const ITEM = "flex w-full menu-line items-center gap-2.5 [&_svg]:size-4 [&_svg]:shrink-0 hover:bg-foreground/5 focus-visible:-outline-offset-2 aria-[current]:chosen aria-[current]:font-semibold"

/** The page you are on, or the one it belongs to. */
const Here = () => <Marker of="page" className="inset-y-1.25" />

type Props = {
  /** It always stays at the top: over the page, or in room of its own above it. */
  place: "fixed" | "sticky"
  /** The page it stands on. */
  view: string
  /** What the review adds. It needs the room, so every page is in the menu there. */
  tools?: ReactNode
  /** The review's steps, before the tools; on a phone in a second row. */
  steps?: ReactNode
}

/** The top of every page. A phone has room for the first link; a button opens the rest there. */
export function SiteHeader({ place, view, tools, steps }: Props) {
  const { account, logOut } = useLogin()
  const { key, pathname, search } = useLocation()
  /** The visit each was opened on. */
  const [open, setOpen] = useState<string | null>(null)
  const openedOn = useRef(pathname)
  const nav = useRef<HTMLElement>(null)
  /** Every link has its place in the bar, as no tools need the room. */
  const spread = useMediaQuery("(min-width: 48rem)") && !tools
  // the visitor went on, or every link has its place again and the button is gone
  if (open !== null && (open !== key || spread)) setOpen(null)
  /** One promise and the review belong to the list. */
  const listed = view === "list" ? "page" : view === "promise" || view === "review" ? "true" : undefined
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
      <SiteLink to={HOME} className="relative isolate mr-auto flex min-h-11 items-center gap-2.25 rounded-full pr-4.5 pl-3 text-lg narrow:pr-3.5 narrow:pl-2.5 font-bold whitespace-nowrap tracking-[-0.035em]">
        <Glass radius={22} frosted />
        <Mascot size={26} />
        {/* the smallest phones have room for the character only */}
        <span className="max-[23.4rem]:sr-only">Paper Trail</span>
      </SiteLink>
      {steps && <div className="flex min-w-0 flex-1 justify-end compact:order-last compact:basis-3/5 compact:justify-start">{steps}</div>}
      {tools && (
        <div className="relative isolate flex min-h-11 items-center gap-0.5 rounded-full px-1.5">
          <Glass radius={22} frosted />
          {tools}
        </div>
      )}
      <nav ref={nav} aria-label="Main" data-tour="views" className="relative isolate flex rounded-full px-1.25 text-base">
        <Glass radius={22} frosted />
        {!tools && (
          <>
            <SiteLink to={PROMISES} aria-current={listed} className={LINK}>{listed && <Here />}{NAMES.list}</SiteLink>
            {links.map(({ to, label, here }) => <SiteLink key={to} to={to} aria-current={here ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{marked(here)}{label}</SiteLink>)}
          </>
        )}
        <Popover open={open !== null} onOpenChange={(to) => { openedOn.current = pathname; setOpen(to ? key : null) }}>
          <PopoverTrigger render={<Button variant="ghost" />} aria-haspopup={undefined} className={cn("h-11 px-2 text-base font-medium text-foreground/80", !tools && "md:hidden")}>
            <MenuIcon aria-hidden="true" />
            {/* there is no room for the word beside the steps in most windows */}
            <span className={cn(tools && "max-xl:sr-only")}>Menu</span>
          </PopoverTrigger>
          {/* a list of links, not a menu or a dialog. on another page the heading has the focus: closing must not take it back */}
          <PopoverContent look="glass" render={<nav />} role="navigation" aria-label="More pages" align="end" className={tools ? "w-52" : "w-60"} finalFocus={() => (spread ? nav.current!.querySelector("a") : openedOn.current === pathname)}>
            <ul className="grid gap-0.5">
              {tools && <li><SiteLink to={PROMISES} aria-current={listed} className={ITEM}><LayoutListIcon aria-hidden="true" />{NAMES.list}</SiteLink></li>}
              {links.map(({ to, label, icon, here }) => <li key={to}><SiteLink to={to} aria-current={here ? "page" : undefined} className={ITEM}>{icon}{label}</SiteLink></li>)}
              {/* the public pages have these with the list of promises */}
              {tools && !account && <li><Link to={LOGIN} state={{ to: `${pathname}${search}` } satisfies LoginState} className={ITEM}><LogInIcon aria-hidden="true" />{NAMES.login}</Link></li>}
              {tools && account && (
                <>
                  <li role="separator" className="mx-3.5 my-1 h-px bg-border" />
                  <li><button type="button" onClick={() => void logOut().then((out) => out && setOpen(null))} className={cn(ITEM, "text-destructive hover:bg-destructive/10")}><LogOutIcon aria-hidden="true" />Log out {account}</button></li>
                </>
              )}
            </ul>
            {!tools && <div role="group" aria-label="Display" className="mt-1.5 flex justify-between gap-2 border-t px-1.5 pt-3 pb-1.5"><ThemeChoice /><MovementChoice /></div>}
          </PopoverContent>
        </Popover>
      </nav>
    </header>
  )
}
