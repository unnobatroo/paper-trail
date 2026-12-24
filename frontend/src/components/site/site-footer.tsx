import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { ThemeChoice } from "@/components/site/theme-choice"
import { CHANGED, HOW, PROMISES, REVIEW } from "@/lib/address"

const SOURCE_CODE = "https://github.com/unnobatroo/paper-trail"
const LINK = "py-2 text-muted-foreground hover:text-foreground narrow:py-2.5"

/** The bottom of the pages one scrolls through. */
export function SiteFooter() {
  return (
    <footer className="relative z-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t bg-background px-10 py-8.5 text-[1.0625rem] narrow:flex-col narrow:items-start narrow:px-4.5 narrow:py-6.5 print:hidden">
      <div className="flex items-center gap-4">
        <Mascot size={54} />
        <p className="text-xl leading-[1.2] font-[680] tracking-[-0.04em]">
          Paper Trail
          <small className="mt-1 block text-[0.9375rem] font-medium tracking-[-0.01em] text-muted-foreground">An independent open source project.</small>
        </p>
      </div>
      <nav aria-label="More" className="flex flex-wrap gap-x-6.5 gap-y-1.5">
        <SiteLink to={PROMISES} className={LINK}>All promises</SiteLink>
        <SiteLink to={CHANGED} className={LINK}>What changed</SiteLink>
        <SiteLink to={HOW} className={LINK}>How it works</SiteLink>
        <a href={REVIEW} className={LINK}>Review</a>
        <a href={SOURCE_CODE} className={LINK}>Source code</a>
      </nav>
      <ThemeChoice />
    </footer>
  )
}
