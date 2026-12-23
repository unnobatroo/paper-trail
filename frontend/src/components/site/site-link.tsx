import type { ComponentProps } from "react"

import { inApp } from "@/lib/in-app"
import { useGo } from "@/lib/site-navigation"

/** A link from one public page to another. */
export function SiteLink({ to, ...props }: ComponentProps<"a"> & { to: string }) {
  const go = useGo()
  return <a href={to} onClick={inApp(() => go(to))} {...props} />
}
