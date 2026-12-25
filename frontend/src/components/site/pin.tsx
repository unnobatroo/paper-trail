import pin from "@/assets/objects/pin.webp"
import { cn } from "@/lib/utils"

/** A push pin, placed by the hole its needle makes. The needle leans, so the head is up to the right, and its shadow falls below it. */
export function Pin({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("absolute size-0", className)}>
      <i className="absolute top-0 left-0 h-1 w-4.5 origin-left -translate-y-1/2 rotate-[14deg] bg-linear-to-r from-black/50 to-black/25 blur-[1px]" />
      <i className="absolute -top-0.5 left-3 h-4 w-6 rotate-[14deg] rounded-full bg-black/30 blur-[3px]" />
      <img src={pin} alt="" width={164} height={200} className="absolute bottom-0 -left-1.75 h-auto w-6.5 max-w-none" />
    </span>
  )
}
