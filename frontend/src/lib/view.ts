import { ABOUT, CHANGED, HOME, HOW, PROMISES } from "@/lib/address"

/** The public pages, by what they show. */
export type View = "front" | "list" | "promise" | "changed" | "how" | "about" | "lost"

const VIEWS: Record<string, View> = { [HOME]: "front", [PROMISES]: "list", [CHANGED]: "changed", [HOW]: "how", [ABOUT]: "about" }

export const viewOf = (path: string): View => VIEWS[path] ?? (path.startsWith(`${PROMISES}/`) ? "promise" : "lost")
