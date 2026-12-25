import { FlagIcon, LinkIcon, type LucideIcon } from "lucide-react"

import type { Schemas } from "@/api/client"

/** What a reader's message is for. */
export const MESSAGE_KINDS: Record<Schemas["ReaderMessageView"]["kind"], { label: string; icon: LucideIcon }> = {
  source: { label: "Suggests a source", icon: LinkIcon },
  problem: { label: "Something’s wrong", icon: FlagIcon },
}
