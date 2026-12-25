import { FlagIcon, LinkIcon, type LucideIcon } from "lucide-react"

import type { Schemas } from "@/api/client"

type Message = Schemas["ReaderMessageView"]

/** What a reader's message is for, in the order they are listed, each on its own paper. */
export const MESSAGE_KINDS: Record<Message["kind"], { label: string; icon: LucideIcon; color: string }> = {
  source: { label: "Suggests a source", icon: LinkIcon, color: "var(--amber-5)" },
  problem: { label: "Something’s wrong", icon: FlagIcon, color: "var(--ruby-5)" },
}

/** The messages of each kind that has any. Within a kind they keep their order. */
export const byKind = (messages: Message[]) =>
  (Object.keys(MESSAGE_KINDS) as Message["kind"][])
    .map((kind) => ({ kind, messages: messages.filter((m) => m.kind === kind) }))
    .filter((group) => group.messages.length)
