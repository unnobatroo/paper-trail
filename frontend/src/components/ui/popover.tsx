import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { Glass } from "@/components/glass"
import { cn } from "@/lib/utils"

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

/** What a thing that opens looks like: DESIGN.md says which is for what. */
const LOOKS = {
  /** A list to pick from or to go somewhere with. */
  glass: "isolate layer-overlay p-1.5 text-popover-foreground",
  /** A hint, or something small to fill in. */
  note: "light slip",
  /** A longer piece of work beside what it is about. */
  paper: "light rounded-xl bg-card text-foreground shadow-paper",
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 10,
  anchor,
  collisionPadding = 10,
  collisionAvoidance,
  positioner,
  look = "note",
  children,
  ...props
}: { look?: keyof typeof LOOKS; /** Classes for what puts it in its place. */ positioner?: string } & PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "anchor" | "collisionPadding" | "collisionAvoidance"
  >) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        anchor={anchor}
        collisionPadding={collisionPadding}
        collisionAvoidance={collisionAvoidance}
        className={cn("isolate z-50", positioner)}
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "relative z-50 flex flex-col gap-0.5 pops outline-hidden",
            LOOKS[look],
            className
          )}
          {...props}
        >
          {look === "glass" && <Glass radius={28} frosted />}
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5 text-sm", className)}
      {...props}
    />
  )
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("font-bold", className)}
      {...props}
    />
  )
}

function PopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={className}
      {...props}
    />
  )
}

const PopoverClose = PopoverPrimitive.Close

export {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
}
