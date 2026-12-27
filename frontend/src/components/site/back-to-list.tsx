import type { ComponentProps } from "react"
import { ArrowLeftIcon } from "lucide-react"

import { Glass } from "@/components/glass"
import { SiteLink } from "@/components/site/site-link"
import { buttonVariants } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

type Props = ComponentProps<typeof SiteLink>

const ARROW = <ArrowLeftIcon className="size-4.5" aria-hidden="true" />

/** The way back to every promise, in a card or where there is no search. */
export const BackToList = ({ className, ...props }: Props) => (
  <SiteLink back className={cn("flex min-h-11 w-fit items-center gap-1.75 text-base text-muted-foreground hover:text-foreground", className)} {...props}>{ARROW}{NAMES.list}</SiteLink>
)

/** The same as a button before the search over a list, where it takes no row of its own. */
export const BackButton = (props: Props) => (
  <Tooltip>
    <TooltipTrigger delay={300} render={<SiteLink back aria-label={NAMES.list} className={cn(buttonVariants({ variant: "glass", size: "icon-lg" }), "shrink-0")} {...props} />}>
      <Glass radius={22} />
      {ARROW}
    </TooltipTrigger>
    <TooltipContent>{NAMES.list}</TooltipContent>
  </Tooltip>
)
