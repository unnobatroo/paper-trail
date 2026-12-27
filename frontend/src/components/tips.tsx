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
        delay={200}
        // small to look at, 44px to a fingertip
        className={cn("relative rounded-md pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0", className)}
        {...props}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent sideOffset={8} collisionPadding={14}>
        {/* what it is about stands right beside it */}
        <PopoverTitle className="sr-only">{about}</PopoverTitle>
        <PopoverDescription render={<div />}>{info}</PopoverDescription>
      </PopoverContent>
    </Popover>
  )
}

/** An "i" that keeps an explanation out of the way, for what has no element of its own to ask. */
export function InfoTip({ about, children }: { about: string; children: ReactNode }) {
  return (
    <Explained
      about={about}
      info={children}
      aria-label={`About: ${about}`}
      className="rounded-full pointer-coarse:after:-inset-x-2"
      render={<Button variant="ghost" size="icon" className="-my-2 size-8 shrink-0 hover:bg-current/10 aria-expanded:bg-current/10 dark:hover:bg-current/10 print:hidden pointer-coarse:min-h-8 pointer-coarse:min-w-8" />}
    >
      <InfoIcon className="size-4.25" strokeWidth={2.2} />
    </Explained>
  )
}
