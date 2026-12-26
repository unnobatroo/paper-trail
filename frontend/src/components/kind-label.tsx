import { BookOpenIcon, CircleHelpIcon, FlagIcon, GaugeIcon, HammerIcon, TargetIcon, type LucideIcon } from "lucide-react"

import { KIND_LABEL } from "@/lib/labels"

const KIND_ICON: Record<string, LucideIcon> = {
  objective: FlagIcon,
  target: TargetIcon,
  measure: HammerIcon,
  indicator: GaugeIcon,
  background: BookOpenIcon,
}

/** The icon of a sort of promise. */
export function KindIcon({ kind }: { kind: string }) {
  const Icon = KIND_ICON[kind] ?? CircleHelpIcon
  return <Icon className="size-4 shrink-0" aria-hidden="true" />
}

/** What sort of promise it is, with its icon. */
export function KindLabel({ kind }: { kind: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <KindIcon kind={kind} />
      <span className="inline-block first-letter:uppercase">{KIND_LABEL[kind] ?? kind}</span>
    </span>
  )
}
