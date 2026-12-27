import type { CSSProperties } from "react"
import { BikeIcon, DropletsIcon, HouseIcon, RecycleIcon, ShapesIcon, ThermometerSunIcon, TreesIcon, UsersIcon, ZapIcon, type LucideIcon } from "lucide-react"

type Look = {
  icon: LucideIcon
  /** The paper its note is written on, and the marker over its promises: a light scale, so what it colours carries .light. */
  color: string
  /** English words a visitor may look it up by: the strategy itself is not in English. */
  words: string
}

/** How each topic of GET /api/meta looks. Which topics there are, and their names, the API says. */
const LOOKS: Record<string, Look> = {
  green: { icon: TreesIcon, color: "var(--grass-5)", words: "tree trees park parks green garden plants nature" },
  energy: { icon: ZapIcon, color: "var(--amber-5)", words: "energy solar panels power electricity" },
  homes: { icon: HouseIcon, color: "var(--orange-5)", words: "home homes house housing building buildings school schools insulation" },
  move: { icon: BikeIcon, color: "var(--sky-5)", words: "bike bikes cycling car cars parking transport traffic bus" },
  heat: { icon: ThermometerSunIcon, color: "var(--ruby-5)", words: "heat heatwave shade cooling hot" },
  waste: { icon: RecycleIcon, color: "var(--violet-5)", words: "waste rubbish recycling plastic compost" },
  water: { icon: DropletsIcon, color: "var(--teal-5)", words: "water rain drinking" },
  people: { icon: UsersIcon, color: "var(--pink-5)", words: "people health education community" },
}
export const OTHER: Look = { icon: ShapesIcon, color: "var(--card)", words: "" }

export const topicLook = (code: string): Look => LOOKS[code] ?? OTHER

/** The marker over a promise, in its topic's colour. Without a topic it is yellow, as soft as they are. */
export const penOf = (code: string | null | undefined) => ({ "--pen": topicLook(code ?? "") === OTHER ? "color-mix(in oklab, var(--mark) 55%, #fff)" : topicLook(code!).color }) as CSSProperties
