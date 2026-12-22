import { useMeta } from "@/api/hooks"

/** The name of the site, its second word under the marker, and whose strategy this one follows. */
export function Logo() {
  const deployment = useMeta().data?.deployment
  return (
    <p className="flex items-baseline gap-3 text-[1.1875rem] font-[720] tracking-[-0.03em] whitespace-nowrap max-sm:mr-auto">
      <span>Paper <span className="marked">Trail</span></span>
      {deployment && <span className="text-sm font-normal tracking-normal text-muted-foreground max-xl:hidden">{deployment}</span>}
    </p>
  )
}
