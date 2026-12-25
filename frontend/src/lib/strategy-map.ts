import { createContext } from "react"

import type { StrategyMap } from "@/lib/promises"

/** The map of the strategy being shown, for every page drawn from it. Undefined while it loads, or without one. */
export const StrategyMapContext = createContext<StrategyMap | undefined>(undefined)
