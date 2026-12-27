import type { ComponentProps, ReactNode } from "react"

import { Clip } from "@/components/site/clip"
import { PopoverContent, PopoverDescription, PopoverTitle } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type Props = Omit<ComponentProps<typeof PopoverContent>, "title"> & {
  title: string
  text?: ReactNode
  /** On a phone it comes up from the lower edge: for what is written in. */
  sheet?: boolean
}

/**
 * A small card that opens at its button, over a page that stays in sight. Escape, a click beside it and its button
 * close it, so what is typed in it is kept outside it. For what can't be undone there is Dialog.
 */
export function NoteCard({ title, text, sheet = false, className, children, ...props }: Props) {
  return (
    // the clip has room between the card and its button
    <PopoverContent
      align="end"
      sideOffset={({ side }) => (side === "bottom" ? 36 : 10)}
      collisionPadding={{ top: 44, right: 10, bottom: 10, left: 10 }}
      positioner={sheet ? "narrow:fixed! narrow:inset-x-0! narrow:top-auto! narrow:bottom-0! narrow:transform-none!" : undefined}
      className={cn("note-card w-[min(27rem,100vw-1.25rem)]", sheet && "narrow:w-full", className)}
      {...props}
    >
      <Clip small at={13} className="[--mm:0.95px] narrow:[--mm:0.95px]" />
      <div className={cn("grid max-h-(--available-height) gap-5 overflow-y-auto scroll-fade scrollbar-none overscroll-contain p-6 narrow:p-5", sheet && "narrow:max-h-[80dvh] narrow:pb-[calc(1.25rem+env(safe-area-inset-bottom))]")}>
        <div className="grid gap-1">
          <PopoverTitle className="type-title">{title}</PopoverTitle>
          {text && <PopoverDescription className="text-muted-foreground">{text}</PopoverDescription>}
        </div>
        {children}
      </div>
    </PopoverContent>
  )
}
