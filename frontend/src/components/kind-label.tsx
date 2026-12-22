import { BookOpenIcon, CircleHelpIcon, FlagIcon, GaugeIcon, HammerIcon, TargetIcon, type LucideIcon } from "lucide-react"

import { KIND_LABEL } from "@/lib/labels"

const KIND_ICON: Record<string, LucideIcon> = {
  objective: FlagIcon,
  target: TargetIcon,
  measure: HammerIcon,
  indicator: GaugeIcon,
  background: BookOpenIcon,
}

/** What sort of promise it is, with its icon. */
export function KindLabel({ kind }: { kind: string }) {
  const Icon = KIND_ICON[kind] ?? CircleHelpIcon
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="inline-block first-letter:uppercase">{KIND_LABEL[kind] ?? kind}</span>
    </span>
  )
}
