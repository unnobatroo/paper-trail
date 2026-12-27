import { createContext, useContext } from "react"

/** Where on the screen a picked-up page was, in pixels. */
export type Lifted = Pick<DOMRect, "x" | "y" | "width" | "height">

type How = {
  /** The page picked up to get there: it flies to its place from where it was. */
  lifted?: Lifted
  /** The visitor is typing a search, and goes on typing there. */
  typing?: boolean
  /** To the list, as it was left. */
  back?: boolean
}

/** Go to another public page. */
export type Go = (to: string, how?: How) => void

export const SiteNavigation = createContext<Go | null>(null)

export function useGo(): Go {
  const go = useContext(SiteNavigation)
  if (!go) throw new Error("useGo needs the public site around it")
  return go
}
