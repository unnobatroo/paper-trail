import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** A few quiet lines, each an icon and what is known. */
export const Facts = ({ className, children }: { className?: string; children: ReactNode }) => <dl className={cn("grid gap-1.5 text-muted-foreground", className)}>{children}</dl>

/** One of them. What it is about is seen, so its name is for a screen reader. */
export const Fact = ({ icon: Icon, label, missing = false, children }: { icon: LucideIcon; label: string; /** Something the record doesn't have. */ missing?: boolean; children: ReactNode }) => (
  <div className="flex items-start gap-2">
    <dt className="flex h-lh shrink-0 items-center"><Icon className={cn("size-4", missing && "text-warning")} aria-hidden="true" /><span className="sr-only">{label}</span></dt>
    <dd className="min-w-0">{children}</dd>
  </div>
)
