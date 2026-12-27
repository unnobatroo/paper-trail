import type { CSSProperties } from "react"
import { BikeIcon, DropletsIcon, HouseIcon, RecycleIcon, ShapesIcon, ThermometerSunIcon, TreesIcon, UsersIcon, ZapIcon, type LucideIcon } from "lucide-react"

type Look = {
  icon: LucideIcon
  /** The paper its note is written on: a light scale, so what it colours carries .light. */
  color: string
  /** The marker over its promises: apart from the colours of the results, and light enough for ink. Without one it is yellow. */
  pen?: string
  /** English words a visitor may look it up by: the strategy itself is not in English. */
  words: string
}

/** How each topic of GET /api/meta looks. Which topics there are, and their names, the API says. */
const LOOKS: Record<string, Look> = {
  green: { icon: TreesIcon, color: "var(--grass-5)", pen: "oklch(0.88 0.2 128)", words: "tree trees park parks green garden plants nature" },
  energy: { icon: ZapIcon, color: "var(--amber-5)", pen: "oklch(0.83 0.14 66)", words: "energy solar panels power electricity" },
  homes: { icon: HouseIcon, color: "var(--orange-5)", pen: "oklch(0.78 0.07 62)", words: "home homes house housing building buildings school schools insulation" },
  move: { icon: BikeIcon, color: "var(--sky-5)", pen: "oklch(0.8 0.1 262)", words: "bike bikes cycling car cars parking transport traffic bus" },
  heat: { icon: ThermometerSunIcon, color: "var(--ruby-5)", pen: "oklch(0.77 0.125 18)", words: "heat heatwave shade cooling hot" },
  waste: { icon: RecycleIcon, color: "var(--violet-5)", pen: "oklch(0.8 0.12 305)", words: "waste rubbish recycling plastic compost" },
  water: { icon: DropletsIcon, color: "var(--teal-5)", pen: "oklch(0.85 0.125 197)", words: "water rain drinking" },
  people: { icon: UsersIcon, color: "var(--pink-5)", pen: "oklch(0.85 0.1 345)", words: "people health education community" },
}
export const OTHER: Look = { icon: ShapesIcon, color: "var(--card)", words: "" }

export const topicLook = (code: string): Look => LOOKS[code] ?? OTHER

/** Marks what is in it with the topic's marker. */
export const penOf = (code: string | null | undefined) => ({ "--pen": topicLook(code ?? "").pen }) as CSSProperties
