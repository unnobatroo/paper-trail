import type { ReactNode } from "react"
import { ArrowLeftIcon, RotateCwIcon } from "lucide-react"

import glass from "@/assets/objects/glass.webp"
import mug from "@/assets/objects/mug.webp"
import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { Button, buttonVariants } from "@/components/ui/button"
import { HOME } from "@/lib/address"
import { cn } from "@/lib/utils"

type Props = {
  title: ReactNode
  text: string
  /** A thing from the desk beside the character, which is lost then. */
  picture?: string
  children: ReactNode
}

/** A whole page for when there is no page to show. */
function Moment({ title, text, picture, children }: Props) {
  return (
    <div className="grid min-h-[calc(100dvh-7.75rem)] content-center justify-items-center gap-3.5 px-6 pt-27.5 pb-17.5 text-center">
      <div aria-hidden="true" className="relative mb-5.5 grid h-47.5 w-80 place-items-center">
        <BlankSheet className="-translate-x-21.5 translate-y-3 -rotate-9" />
        <BlankSheet className="translate-x-21.5 translate-y-4 rotate-8" />
        <Mascot size={124} mood={picture ? "lost" : "calm"} className="z-1" />
        {picture && <img src={picture} alt="" className="absolute z-2 w-24 translate-x-24 translate-y-14.5 drop-shadow-[0_12px_10px_#0004]" />}
      </div>
      <h1 tabIndex={-1} className="text-[clamp(2.5rem,5vw,4.5rem)] leading-[1.12] font-[660] tracking-[-0.06em] outline-none">{title}</h1>
      <p className="text-[1.1875rem] text-foreground/80">{text}</p>
      {children}
    </div>
  )
}

function BlankSheet({ className }: { className: string }) {
  return (
    <span className={cn("light absolute grid w-28 paper page-shape content-start gap-2.25 px-3.5 py-4 *:h-1.25 *:rounded-full *:bg-black/10", className)}>
      <i /><i /><i className="bg-mark!" /><i /><i className="w-3/5" />
    </span>
  )
}

export function Loading() {
  return (
    <div role="status">
      <Moment title="Getting the papers out" text="One moment.">
        <span aria-hidden="true" className="mt-2 h-3.5 w-45 overflow-clip rounded-full bg-soft">
          <i className="block size-full origin-left animate-stroke rounded-full bg-mark" />
        </span>
      </Moment>
    </div>
  )
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <Moment picture={mug} title={<>The papers <Highlight>didn’t arrive</Highlight></>} text="We couldn’t reach the server. It may just need a moment.">
        <Button size="pill" className="mt-3.5" onClick={onRetry}><RotateCwIcon strokeWidth={2.4} aria-hidden="true" />Try again</Button>
      </Moment>
    </div>
  )
}

export function Lost() {
  return (
    <Moment picture={glass} title={<>This page isn’t <Highlight>in the pile</Highlight></>} text="The link may be old, or the promise may have been removed.">
      <SiteLink to={HOME} className={cn(buttonVariants({ size: "pill" }), "mt-3.5")}><ArrowLeftIcon strokeWidth={2.4} aria-hidden="true" />Back to the desk</SiteLink>
    </Moment>
  )
}
