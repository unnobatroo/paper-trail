import { useCallback, useMemo, useState } from "react"

import { useMeta } from "@/api/hooks"
import { NotSent, useReaderMessages } from "@/api/reader-messages"
import { useIsMobile } from "@/hooks/use-mobile"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { byKind, KINDS, MESSAGE_KINDS } from "@/lib/message-kinds"
import { usePrefs } from "@/lib/prefs"
import { plain } from "@/lib/promises"

/** What readers sent, for whoever has the review key: the messages the search leaves, and which one is open. It lives with the page, as the rest of the review's work does. */
export function useInbox({ stage, q, about, messageId }: WorkspaceAddress) {
  const isMobile = useIsMobile()
  const { reviewKey } = usePrefs()
  const on = useMeta().data?.reader_messages
  const { data, error, isLoading, refetch } = useReaderMessages(reviewKey)
  // gone from here at once; the server's list may be a moment behind
  const [dealt, setDealt] = useState<number[]>([])
  const markDealt = useCallback((id: number) => setDealt((ids) => [...ids, id]), [])

  const reading = stage === "readers"
  const waiting = useMemo(() => data?.filter((m) => !dealt.includes(m.id)), [data, dealt])
  const messages = useMemo(() => {
    const words = plain(q).split(/\s+/)
    const found = waiting?.filter((m) => {
      if (about.length && !about.includes(m.kind)) return false
      const text = plain([m.promise_title, m.note, m.url].join(" "))
      return words.every((word) => text.includes(word))
    }) ?? []
    // as they are listed: the next one on the desk is the next in the list
    return byKind(found).flatMap((group) => group.messages)
  }, [waiting, about, q])
  /** No key, or a wrong one. */
  const refused = !reviewKey || (error instanceof NotSent && error.status === 403)

  return {
    reading, refused, messages, markDealt, refetch,
    /** The step is there for a reviewer. When readers can't send any more, those still waiting are dealt with first. */
    shown: !refused && (on !== false || reading || !!waiting?.length),
    /** What the list can be narrowed to, whatever is searched for. */
    kinds: KINDS.map((kind) => ({ value: kind, label: MESSAGE_KINDS[kind].label, short: MESSAGE_KINDS[kind].short, icon: MESSAGE_KINDS[kind].icon, count: waiting?.filter((m) => m.kind === kind).length ?? 0 })),
    /** How many wait, whatever is searched for. Unknown when they couldn't be loaded. */
    count: waiting?.length ?? (isLoading ? 0 : undefined),
    loaded: !!waiting,
    failed: !!error && !waiting,
    // a wide screen always has one on the desk
    message: messages.find((m) => m.id === messageId) ?? (isMobile ? undefined : messages[0]),
  }
}

export type Inbox = ReturnType<typeof useInbox>
