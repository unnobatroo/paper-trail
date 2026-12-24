import { SiteLink } from "@/components/site/site-link"
import { resultPath, topicPath } from "@/lib/address"
import type { Plan } from "@/lib/wall/arrange"

/** Where nothing can be pointed at first, a tile doesn't say what it is: a tap on a group leads to its promises in the list. */
export function GroupLinks({ plan }: { plan: Plan }) {
  const pathOf = plan.arrangement === "topics" ? topicPath : resultPath
  return plan.groups.map((g) => (
    <SiteLink
      key={g.key}
      to={pathOf(g.key)}
      aria-label={`${g.label}, ${g.ids.length} ${g.ids.length === 1 ? "promise" : "promises"}`}
      className="absolute rounded-lg outline-offset-2 active:bg-foreground/8"
      style={{ left: g.x, top: g.y, width: g.width, height: g.height }}
    />
  ))
}
