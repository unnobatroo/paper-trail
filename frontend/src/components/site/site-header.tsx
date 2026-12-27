import { useRef, useState, type ReactNode } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { LogOutIcon, MenuIcon, UserRoundIcon } from "lucide-react"
import { useLocation } from "react-router"

import { Marker } from "@/components/site/marker"
import { Mascot } from "@/components/site/mascot"
import { Glass } from "@/components/glass"
import { SiteLink } from "@/components/site/site-link"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ABOUT, CHANGED, HOME, HOW, LOGIN, PROMISES, REVIEW } from "@/lib/address"
import { useCanReview, useLogin } from "@/lib/can-review"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

const LINK = "relative whitespace-nowrap inline-flex min-h-11 items-center px-3.25 narrow:px-2.5 text-foreground/80 transition-colors hover:text-foreground aria-[current]:text-foreground"
const ITEM = "flex min-h-11 items-center rounded-md px-2.5 text-base hover:bg-ink/8 focus-visible:-outline-offset-2 aria-[current=page]:font-[680]"

/** The page you are on, or the one it belongs to. */
const Here = () => <Marker of="page" className="inset-y-1.25" />

type Props = {
  /** Whether it stays over what scrolls under it, goes with the page, or has room of its own above it. */
  place: "fixed" | "absolute" | "relative"
  /** The page it stands on. */
  view: string
  /** What the review adds. It needs the room, so every page is in the menu there. */
  tools?: ReactNode
  /** The review's steps, in the middle; on a phone in a second row. */
  steps?: ReactNode
  /** What it says between the name and the links. */
  notice?: ReactNode
}

/** The top of every page. A phone has room for the first link; a button opens the rest there. */
export function SiteHeader({ place, view, tools, steps, notice }: Props) {
  const canReview = useCanReview()
  const { account, logOut } = useLogin()
  const { key, pathname } = useLocation()
  /** The visit each was opened on. */
  const [open, setOpen] = useState<string | null>(null)
  const [asked, setAsked] = useState<string | null>(null)
  const openedOn = useRef(pathname)
  const nav = useRef<HTMLElement>(null)
  /** For the person icon, and for every link where no tools need the room. */
  const roomy = useMediaQuery("(min-width: 48rem)")
  const spread = roomy && !tools
  // the visitor went on, or every link has its place again and the button is gone
  if (open !== null && (open !== key || spread)) setOpen(null)
  if (asked !== null && (asked !== key || !roomy)) setAsked(null)
  const review = view === "review"
  /** For whoever may decide, and on the page itself, which everyone can read. */
  const toReview = canReview || review
  /** Its pill has a place only where the links have one. */
  const marked = (here: boolean) => here && spread && <Here />
  const leave = async () => {
    if (!(await logOut())) return
    // what had the focus goes away with the account
    const stayed = document.activeElement?.matches("body, [data-log-out]")
    setOpen(null)
    if (roomy && stayed) nav.current?.querySelector<HTMLElement>("a, button")?.focus()
  }
  const links = [
    { to: CHANGED, label: NAMES.changed, here: view === "changed" },
    { to: HOW, label: NAMES.how, here: view === "how" },
    { to: ABOUT, label: NAMES.about, here: view === "about" },
  ]
  return (
    <header
      className={cn(
        "pointer-events-none inset-x-0 top-0 z-20 flex items-start justify-end gap-x-2 gap-y-2 px-4.5 pt-2.5 *:pointer-events-auto narrow:px-2.5 print:hidden",
        steps && "compact:flex-wrap",
        place,
        // words that pass between the pieces of glass fade out
        place === "fixed" && "before:absolute before:inset-x-0 before:top-0 before:-z-1 before:h-16 before:bg-linear-to-b before:from-background/90 before:from-45% before:to-background/0",
      )}
    >
      <SiteLink to={HOME} className="relative isolate mr-auto flex min-h-11 items-center gap-2.25 rounded-full pr-4.5 pl-3 text-lg narrow:pr-3.5 narrow:pl-2.5 font-bold whitespace-nowrap tracking-[-0.035em]">
        <Glass radius={22} />
        <Mascot size={26} />
        {/* the smallest phones have room for the character only */}
        <span className="max-[23.4rem]:sr-only">Paper Trail</span>
      </SiteLink>
      {steps && <div className="flex min-w-0 flex-1 justify-center compact:order-last compact:basis-3/5 compact:justify-start">{steps}</div>}
      {notice && <div className="flex min-h-11 items-center gap-3 empty:hidden compact:order-last">{notice}</div>}
      {tools && (
        <div className="relative isolate flex min-h-11 items-center gap-0.5 rounded-full px-1.5">
          <Glass radius={22} />
          {tools}
        </div>
      )}
      <nav ref={nav} aria-label="Main" data-tour="views" className="relative isolate flex rounded-full px-1.25 text-[0.9375rem]">
        <Glass radius={22} />
        {!tools && (
          <>
            <SiteLink to={PROMISES} aria-current={view === "list" ? "page" : view === "promise" ? "true" : undefined} className={LINK}>{(view === "list" || view === "promise") && <Here />}{NAMES.list}</SiteLink>
            {links.map(({ to, label, here }) => <SiteLink key={to} to={to} aria-current={here ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{marked(here)}{label}</SiteLink>)}
            {toReview && <SiteLink to={REVIEW} aria-current={review ? "page" : undefined} className={cn(LINK, "max-md:hidden")}>{marked(review)}{NAMES.review}</SiteLink>}
          </>
        )}
        <Popover open={open !== null} onOpenChange={(to) => { openedOn.current = pathname; setOpen(to ? key : null) }}>
          <PopoverTrigger render={<Button variant="ghost" />} aria-haspopup={undefined} className={cn("h-11 px-2 text-[0.9375rem] font-medium text-foreground/80", !tools && "md:hidden")}>
            <MenuIcon aria-hidden="true" />
            {/* a phone has no room for the word beside the tools */}
            <span className={cn(tools && "max-sm:sr-only")}>Menu</span>
          </PopoverTrigger>
          {/* a list of links, not a menu or a dialog. on another page the heading has the focus: closing must not take it back */}
          <PopoverContent render={<nav />} role="navigation" aria-label="More pages" align="end" className="w-48 p-1.5" finalFocus={() => (spread ? nav.current!.querySelector("a") : openedOn.current === pathname)}>
            <ul>
              {tools && <li><SiteLink to={PROMISES} className={ITEM}>{NAMES.list}</SiteLink></li>}
              {links.map(({ to, label, here }) => <li key={to}><SiteLink to={to} aria-current={here ? "page" : undefined} className={ITEM}>{label}</SiteLink></li>)}
              {toReview && <li><SiteLink to={REVIEW} aria-current={review ? "page" : undefined} className={ITEM}>{NAMES.review}</SiteLink></li>}
              {/* the person icon has these where it has room */}
              {!account && <li className="md:hidden"><SiteLink to={LOGIN} aria-current={view === "login" ? "page" : undefined} className={ITEM}>{NAMES.login}</SiteLink></li>}
              {account && <li className="md:hidden"><button type="button" data-log-out="" onClick={() => void leave()} className={cn(ITEM, "w-full gap-2 border-t")}><LogOutIcon className="size-4" aria-hidden="true" />Log out {account}</button></li>}
            </ul>
          </PopoverContent>
        </Popover>
      </nav>
      <div className="relative isolate rounded-full max-md:hidden">
        <Glass radius={22} />
        {account ? (
          <Popover open={asked !== null} onOpenChange={(to) => setAsked(to ? key : null)}>
            {/* on ink: someone is there */}
            <PopoverTrigger render={<Button variant="ghost" size="icon" title="Your account" aria-label="Your account" />} className="size-11 rounded-full"><span className="grid size-7.5 place-items-center rounded-full bg-foreground text-background"><UserRoundIcon className="size-4" /></span></PopoverTrigger>
            <PopoverContent align="end" aria-label="Your account" finalFocus={() => roomy || nav.current!.querySelector<HTMLElement>("a, button")} className="w-60 gap-3 p-4">
              <p>You’re logged in as <strong>{account}</strong>.</p>
              <Button variant="glass" data-log-out="" onClick={() => void leave()}><LogOutIcon aria-hidden="true" />Log out</Button>
            </PopoverContent>
          </Popover>
        ) : (
          <SiteLink to={LOGIN} title={NAMES.login} aria-label={NAMES.login} aria-current={view === "login" ? "page" : undefined} className="relative grid size-11 place-items-center rounded-full text-foreground/80 transition-colors hover:text-foreground aria-[current]:text-foreground">
            {view === "login" && <i aria-hidden="true" className="absolute inset-1.25 -z-1 rounded-full chosen" />}
            <UserRoundIcon className="size-4.25" aria-hidden="true" />
          </SiteLink>
        )}
      </div>
    </header>
  )
}
