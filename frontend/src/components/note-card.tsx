import type { ComponentProps, ReactNode } from "react"

import { Clip } from "@/components/site/clip"
import { PaperClip } from "@/components/site/paper-clip"
import { CloseButton } from "@/components/ui/close-button"
import { PopoverClose, PopoverContent, PopoverDescription, PopoverTitle } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type Props = Omit<ComponentProps<typeof PopoverContent>, "title" | "look"> & {
  /** Its name. The button that opens it and what is in it say it already, so only `headline` shows it. */
  title: string
  headline?: boolean
  text?: ReactNode
  /** White instead of yellow: only for a letter, which is a sheet of paper itself. */
  paper?: boolean
  /** Under a bar full of buttons: there its clip only comes where it covers none of them. */
  crowded?: boolean
  /** Its last row has a Cancel, which stands in for the X. */
  cancels?: boolean
}

/**
 * A card with a title that opens at its button, over a page that stays in sight; on a phone it comes up from the
 * lower edge. Its X, Escape, a click beside it and its button close it, so what is typed in it is kept outside it.
 */
export function NoteCard({ title, headline = false, text, paper = false, crowded = false, cancels = false, className, children, ...props }: Props) {
  return (
    <PopoverContent
      look={paper ? "paper" : "note"}
      align="end"
      // above, there has to be room for the clip too
      collisionPadding={{ top: 76, right: 10, bottom: 10, left: 10 }}
      positioner="narrow:fixed! narrow:inset-x-0! narrow:top-auto! narrow:bottom-(--keyboard)! narrow:transform-none!"
      className={cn("note-card w-[min(27rem,100vw-1.25rem)] narrow:w-full", className)}
      {...props}
    >
      {paper ? <Clip at={12} /> : <PaperClip className={crowded ? "[--mm:0.15rem] max-[88rem]:hidden" : undefined} />}
      <div className={cn("grid max-h-(--available-height) gap-4 overflow-y-auto scroll-fade scrollbar-none overscroll-contain p-6 narrow:max-h-[min(80dvh,100dvh-var(--keyboard)-3.5rem)] narrow:p-5 narrow:pb-[calc(1.25rem+env(safe-area-inset-bottom))]", !paper && "pt-10 narrow:pt-10")}>
        <div className={cn("grid gap-1", !headline && !text && "sr-only")}>
          <PopoverTitle className={headline ? "type-title" : "sr-only"}>{title}</PopoverTitle>
          {text && <PopoverDescription className="text-muted-foreground">{text}</PopoverDescription>}
        </div>
        {children}
      </div>
      {/* last, so what is to be filled in has the focus first */}
      {!cancels && <PopoverClose render={<CloseButton />} />}
    </PopoverContent>
  )
}
