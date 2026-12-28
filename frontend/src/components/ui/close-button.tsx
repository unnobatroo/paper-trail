import type { ComponentProps } from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** The X of whatever opens: the same one everywhere. It sits half over the upper edge, so it takes no room from what is inside, and a fingertip has 44px. */
export const CloseButton = ({ className, ...props }: Omit<ComponentProps<typeof Button>, "variant" | "size" | "children">) => (
  <Button aria-label="Close" variant="secondary" size="icon" className={cn("absolute -top-4.5 right-4 z-5 size-9 min-h-0 min-w-0 text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-1", className)} {...props}>
    <XIcon className="size-5" strokeWidth={2.6} aria-hidden="true" />
  </Button>
)
