import { ABOUT, CHANGED, HOME, HOW, LOGIN, PROMISES } from "@/lib/address"

/** The public pages, by what they show. */
export type View = "front" | "list" | "promise" | "changed" | "how" | "about" | "login" | "lost"

const VIEWS: Record<string, View> = { [HOME]: "front", [PROMISES]: "list", [CHANGED]: "changed", [HOW]: "how", [ABOUT]: "about", [LOGIN]: "login" }

/** What a page is called: in the menu bar, at the bottom and in the tab. */
export const NAMES = { list: "All promises", changed: "What changed", how: "How it works", about: "About", login: "Log in", review: "Review" } as const

/** The pages from left to right, as the header has them. */
const ORDER: View[] = ["front", "list", "promise", "changed", "how", "about", "login", "lost"]
const SLIDES: View[] = ["changed", "how", "about", "login"]

/** Whether the whole page slides away for the next one. Between the others the pages of the strategy fly, one by one. */
export const slides = (from: View, to: View): boolean => from !== to && (SLIDES.includes(from) || SLIDES.includes(to))

/** On which side of a page another one is. */
export const sideOf = (from: View, to: View): "back" | "on" => (ORDER.indexOf(to) < ORDER.indexOf(from) ? "back" : "on")

export const viewOf = (path: string): View => VIEWS[path] ?? (path.startsWith(`${PROMISES}/`) ? "promise" : "lost")
