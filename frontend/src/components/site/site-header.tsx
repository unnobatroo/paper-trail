import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { CHANGED, HOME, HOW, PROMISES, REVIEW } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"
import { cn } from "@/lib/utils"

const LINK = "whitespace-nowrap inline-flex min-h-11 items-center text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground"

type Props = {
  /** It stays at the top, over what scrolls under it. */
  fixed: boolean
  /** The page it stands on. */
  view: string
}

/** The top of every public page. A phone has room for two links; the footer has them all. */
export function SiteHeader({ fixed, view }: Props) {
  const canReview = useCanReview()
  return (
    <header
      className={cn(
        "pointer-events-none inset-x-0 top-0 z-20 flex h-15 items-center justify-between gap-4 px-6 *:pointer-events-auto narrow:px-4 print:hidden",
        fixed ? "fixed bg-linear-to-b from-background from-72% to-background/0" : "absolute",
      )}
    >
      <SiteLink to={HOME} className="flex min-h-11 items-center gap-2.25 text-lg font-bold whitespace-nowrap tracking-[-0.035em]">
        <Mascot size={26} />
        {/* the smallest phones have room for the character only */}
        <span className="max-[23.4rem]:sr-only">Paper Trail</span>
      </SiteLink>
      <nav aria-label="Main" className="flex gap-6.5 text-[0.9375rem] narrow:gap-4.5">
        <SiteLink to={PROMISES} aria-current={view === "list" ? "page" : view === "promise" ? "true" : undefined} className={LINK}>All promises</SiteLink>
        <SiteLink to={CHANGED} aria-current={view === "changed" ? "page" : undefined} className={LINK}>What changed</SiteLink>
        <SiteLink to={HOW} aria-current={view === "how" ? "page" : undefined} className={cn(LINK, "narrow:hidden")}>How it works</SiteLink>
        {canReview && <a href={REVIEW} className={cn(LINK, "narrow:hidden")}>Review</a>}
      </nav>
    </header>
  )
}
