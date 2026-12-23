import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"
import clip from "@/assets/objects/clip.webp"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-background/78 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      {/* also over a sheet it was opened from */}
      <DialogOverlay forceRender />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          // a sheet of paper held by a clip, put down on the desk a little askew. what is on it scrolls, not the clip
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-5.5rem)] w-[min(30rem,100vw-1.75rem)] -translate-1/2 -rotate-[0.6deg] flex-col rounded-[4px] bg-popover text-base text-popover-foreground shadow-[var(--paper-drop),0_40px_80px_-24px_#0006] outline-none transition-[opacity,translate,rotate] duration-280 ease-settle [--pad:2.125rem] narrow:[--pad:1.25rem] data-ending-style:-translate-y-[calc(50%-3.75rem)] data-ending-style:rotate-4 data-ending-style:opacity-0 data-starting-style:-translate-y-[calc(50%-3.75rem)] data-starting-style:rotate-4 data-starting-style:opacity-0",
          className
        )}
        {...props}
      >
        <img src={clip} alt="" className="pointer-events-none absolute -top-10 left-1/2 z-1 w-18.5 -translate-x-1/2 -rotate-27 narrow:-top-8 narrow:w-14 drop-shadow-[0_3px_3px_#0004] dark:brightness-150" />
        <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-(--pad)">{children}</div>
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="secondary"
                className="absolute top-[calc(var(--pad)-0.375rem)] right-(--pad)"
                size="icon-lg"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // stays in sight while a tall dialog scrolls; also, a button that has focus on opening doesn't
        // scroll the dialog to its end. not in a dialog with fields, which it would cover, nor where the
        // window has room for little else
        "-mx-(--pad) -mb-(--pad) flex flex-col-reverse gap-2.5 rounded-b-[4px] bg-popover px-(--pad) pt-2 pb-(--pad) sm:flex-row sm:justify-end [@media(height>=20rem)]:sticky [@media(height>=20rem)]:-bottom-(--pad) [[data-slot=dialog-content]:has(input)_&]:static",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "pr-14 text-[1.875rem] leading-[1.1] font-[660] tracking-[-0.05em]",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "pr-14 text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
