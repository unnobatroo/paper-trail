import type { ComponentProps, ReactNode } from "react"
import { InfoIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"

type ExplainedProps = Omit<ComponentProps<typeof PopoverTrigger>, "children"> & {
  /** The element itself. */
  children?: ReactNode
  about: string
  /** What it says about itself when asked. */
  info: ReactNode
}

/**
 * An element that explains itself. A popover and not a tooltip, so it opens on hover, on a tap
 * and from the keyboard alike.
 */
export function Explained({ about, info, children, ...props }: ExplainedProps) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={150} {...props}>
        {children}
      </PopoverTrigger>
      <PopoverContent className="layer-overlay gap-1 p-3 text-pretty ring-0">
        <PopoverTitle>{about}</PopoverTitle>
        <PopoverDescription>{info}</PopoverDescription>
      </PopoverContent>
    </Popover>
  )
}

/** The look of a badge that explains itself: only its size to press and its focus ring. */
export const BADGE_TRIGGER =
  "inline-flex min-h-6 items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

/** An "i" that keeps an explanation out of the way, for what has no element of its own to ask. */
export function InfoTip({ about, children }: { about: string; children: ReactNode }) {
  return (
    <Explained
      about={about}
      info={children}
      aria-label={`About: ${about}`}
      render={<Button variant="ghost" size="icon-xs" className="shrink-0 rounded-full text-muted-foreground print:hidden" />}
    >
      <InfoIcon />
    </Explained>
  )
}
