import { BookOpenIcon, CircleHelpIcon, CompassIcon, InfoIcon, KeyboardIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export type HelpActions = { onTour: () => void; onIntro: () => void; onGlossary: () => void; onShortcuts: () => void }

/** Where the cards it leads to open. */
export const helpButton = () => document.querySelector("[data-tour=help]")

/** Everything that explains the site, in one place. */
export function HelpMenu({ onTour, onIntro, onGlossary, onShortcuts }: HelpActions) {
  const meta = useMeta()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" title="Help" aria-label="Help" data-tour="help" />}>
        <CircleHelpIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={onTour}>
          <CompassIcon />
          Show me around
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onIntro}>
          <InfoIcon />
          What Paper Trail does
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {!!meta.data?.glossary.length && (
          <DropdownMenuItem onClick={onGlossary}>
            <BookOpenIcon />
            Glossary
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onShortcuts} className="max-md:hidden">
          <KeyboardIcon />
          Keyboard shortcuts
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
