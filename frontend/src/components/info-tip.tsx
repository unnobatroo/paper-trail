import type { ComponentProps, ReactNode } from "react"
import { InfoIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type ExplainedProps = Omit<ComponentProps<typeof PopoverTrigger>, "children" | "className"> & {
  /** The element itself. */
  children?: ReactNode
  className?: string
  about: string
  /** What it says about itself when asked. */
  info: ReactNode
}

/**
 * An element that explains itself. A popover and not a tooltip, so it opens on hover, on a tap
 * and from the keyboard alike.
 */
export function Explained({ about, info, children, className, ...props }: ExplainedProps) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={300}
        // small to look at, 44px to a fingertip
        className={cn("relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0", className)}
        {...props}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent className="gap-1 p-3 text-pretty">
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
      className="pointer-coarse:after:-inset-x-2.5"
      render={<Button variant="ghost" size="icon-xs" className="shrink-0 rounded-full text-muted-foreground print:hidden" />}
    >
      <InfoIcon />
    </Explained>
  )
}
