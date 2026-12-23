import type { CSSProperties } from "react"

import { DeskThing, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import { SiteLink } from "@/components/site/site-link"
import { topicPath } from "@/lib/address"
import type { Topic } from "@/lib/filters"
import type { NoteSpot } from "@/lib/desk"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Props = DeskProps & { topic: Topic; spot: NoteSpot }

/** A note stuck to the desk that leads to every promise about a topic. */
export function TopicNote({ topic, ...thing }: Props) {
  const { icon: Icon, color } = topicLook(topic.code)
  return (
    <DeskThing {...thing} landed={useLanded()} className={cn("narrow:hidden", thing.spot.roomy && "tight:hidden")}>
      <SiteLink
        to={topicPath(topic.code)}
        draggable={false}
        style={{ "--note": color } as CSSProperties}
        className="light flex size-26 cursor-[inherit] flex-col justify-between rounded-[2px_2px_14px_2px/2px_2px_5px_2px] note-paper p-3 text-[0.9062rem] leading-[1.12] font-[650] tracking-[-0.03em]"
      >
        <Icon className="size-5" strokeWidth={2.2} aria-hidden="true" />
        {topic.label}
      </SiteLink>
    </DeskThing>
  )
}
