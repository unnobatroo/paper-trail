import type { CSSProperties } from "react"
import { motion } from "motion/react"

import { DeskThing, ROOMY, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import { SiteLink } from "@/components/site/site-link"
import { topicPath } from "@/lib/address"
import type { Topic } from "@/lib/filters"
import type { NoteSpot } from "@/lib/desk"
import { GLIDE } from "@/lib/motion"
import { topicLook } from "@/lib/topics"

/** Only the lower right corner has come loose. Here and not in a class, for Motion to keep them in shape. */
const NOTE = { borderTopLeftRadius: 2, borderTopRightRadius: 2, borderBottomLeftRadius: 2, borderBottomRightRadius: 12 }

type Props = DeskProps & { topic: Topic; spot: NoteSpot }

/** A note stuck to the desk that leads to every promise about a topic. */
export function TopicNote({ topic, ...thing }: Props) {
  const { icon: Icon, color } = topicLook(topic.code)
  return (
    <DeskThing {...thing} landed={useLanded(thing.settled)} className={thing.spot.roomy ? ROOMY : undefined}>
      <SiteLink
        to={topicPath(topic.code)}
        draggable={false}
        style={{ "--note": color } as CSSProperties}
        className="light relative isolate flex size-26 narrow:size-23 cursor-[inherit] flex-col justify-between p-3 narrow:p-2.5 text-ink text-[0.9375rem] narrow:text-[0.875rem] leading-[1.12] font-[650] tracking-[-0.03em]"
      >
        {/* the paper goes along to the topic's place over the list */}
        <motion.i layoutId={`topic ${topic.code}`} layoutDependency="desk" transition={GLIDE} style={NOTE} className="absolute inset-0 -z-1 note-paper" />
        <Icon className="size-5" strokeWidth={2.2} aria-hidden="true" />
        {topic.label}
      </SiteLink>
    </DeskThing>
  )
}
