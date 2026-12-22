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
      <PopoverContent className="gap-0.5 px-3 py-2.5 text-pretty">
        <PopoverTitle>{about}</PopoverTitle>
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
      className="pointer-coarse:after:-inset-x-2"
      render={<Button variant="ghost" size="icon-xs" className="shrink-0 rounded-full print:hidden pointer-coarse:min-h-6 pointer-coarse:min-w-6" />}
    >
      <InfoIcon className="size-4" />
    </Explained>
  )
}
