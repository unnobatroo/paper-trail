import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { viewPath, type View } from "@/lib/address"
import { inApp } from "@/lib/in-app"

type Props = { view: Exclude<View, "commitment">; current: View; icon: LucideIcon; onView: (view: Exclude<View, "commitment">) => void; children: ReactNode }

/** A page of the site as a link: what it shows is in the address, so it can be shared and bookmarked. */
export function ViewLink({ view, current, icon: Icon, onView, children }: Props) {
  return (
    <a
      href={viewPath(view)}
      aria-current={view === current ? "page" : undefined}
      onClick={inApp(() => onView(view))}
      className="inline-flex h-9 items-center gap-2 rounded-lg px-3 font-[580] whitespace-nowrap text-muted-foreground hover:bg-soft hover:text-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
    >
      <Icon className="size-4 max-sm:hidden" aria-hidden="true" />
      {children}
    </a>
  )
}
