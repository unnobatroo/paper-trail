import { Link } from "react-router"

import { useMeta } from "@/api/hooks"
import { Mascot } from "@/components/site/mascot"
import { HOME } from "@/lib/address"

/** The name of the site, and whose strategy this one follows. */
export function Logo() {
  const deployment = useMeta().data?.deployment
  return (
    <p className="flex items-center gap-3 whitespace-nowrap max-sm:mr-auto">
      <Link to={HOME} className="flex min-h-11 items-center gap-2.25 text-lg font-bold tracking-[-0.035em]"><Mascot size={26} />Paper Trail</Link>
      {deployment && <span className="text-sm text-muted-foreground max-xl:hidden">{deployment}</span>}
    </p>
  )
}
