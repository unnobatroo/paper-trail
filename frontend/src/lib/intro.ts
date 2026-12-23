import { readSaved, save } from "@/lib/storage"

const SEEN = "paper-trail:intro-seen"

/** Whether this browser has seen the introduction; it opens by itself only the first time, and
    never where that can't be remembered. */
export const introSeen = () => readSaved(SEEN, "1") === "1"

export const markIntroSeen = () => save(SEEN, "1")
