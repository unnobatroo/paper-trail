import { useRef, type ComponentProps } from "react"
import { BookOpenIcon, CompassIcon, InfoIcon, KeyboardIcon, LogInIcon, LogOutIcon, SlidersHorizontalIcon } from "lucide-react"
import { Link, useLocation } from "react-router"

import { useMeta } from "@/api/hooks"
import { Settings } from "@/components/shell/settings"
import { Button, buttonVariants } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { LOGIN, type LoginState } from "@/lib/address"
import { useLogin } from "@/lib/can-review"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

/** The cards that open at a button of their own. */
type Card = "intro" | "glossary" | "shortcuts"
export type HelpActions = { onTour: () => void; /** The card that is open. */ card: string | null; onCard: (card: Card) => void }

/** Where each card opens: at its own button. */
export const helpButton = (card: Card) => () => document.querySelector(`[data-help=${card}]`)

/** A button that is only an icon, and says its name to whoever points at it. */
function Tool({ name, className, ...props }: { name: string } & ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger delay={300} render={<Button variant="ghost" size="icon" aria-label={name} className={className} {...props} />} />
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}

/** What makes a button open its card, and close it again. */
const opener = ({ card, onCard }: Pick<HelpActions, "card" | "onCard">) => (name: Card) =>
  ({ "data-help": name, "aria-haspopup": "dialog", "aria-expanded": card === name, onClick: () => onCard(name) }) as const

/** What Paper Trail does, beside its name. */
export const AboutTool = (props: Pick<HelpActions, "card" | "onCard">) => (
  <Tool name="What Paper Trail does" {...opener(props)("intro")}><InfoIcon /></Tool>
)

/** What the review has beside its steps: help, settings and the way out, each one press away. */
export function ReviewTools({ onTour, card, onCard }: HelpActions) {
  const meta = useMeta()
  const { account, logOut } = useLogin()
  const { pathname, search } = useLocation()
  const place = useRef<HTMLDivElement>(null)
  const leave = async () => {
    // the button goes away with the account: the focus goes to what takes its place
    if (await logOut()) requestAnimationFrame(() => place.current?.querySelector<HTMLElement>(":scope > :last-child")?.focus())
  }
  const opens = opener({ card, onCard })
  return (
    <div ref={place} data-tour="help" className="flex items-center gap-0.5">
      <Tool name="Show me around" onClick={onTour}><CompassIcon /></Tool>
      {!!meta.data?.glossary.length && <Tool name="Glossary" {...opens("glossary")}><BookOpenIcon /></Tool>}
      <Tool name="Keyboard shortcuts" {...opens("shortcuts")} className="max-md:hidden"><KeyboardIcon /></Tool>
      <Settings trigger={<PopoverTrigger render={<Tool name="Settings" />}><SlidersHorizontalIcon /></PopoverTrigger>} />
      {account
        ? <Tool name={`Log out ${account}`} aria-label="Log out" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void leave()}><LogOutIcon /></Tool>
        : <Link to={LOGIN} state={{ to: `${pathname}${search}` } satisfies LoginState} title={NAMES.login} aria-label={NAMES.login} className={cn(buttonVariants({ variant: "ghost", size: "icon" }))}><LogInIcon aria-hidden="true" /></Link>}
    </div>
  )
}
