import type { ComponentProps } from "react"
import { ArrowLeftIcon } from "lucide-react"

import { SiteLink } from "@/components/site/site-link"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

/** The way back to every promise, over what lies beside the list or in its card. */
export const BackToList = ({ className, ...props }: ComponentProps<typeof SiteLink>) => (
  <SiteLink back className={cn("flex min-h-11 w-fit items-center gap-1.75 text-base text-muted-foreground hover:text-foreground", className)} {...props}><ArrowLeftIcon className="size-4.5" aria-hidden="true" />{NAMES.list}</SiteLink>
)
