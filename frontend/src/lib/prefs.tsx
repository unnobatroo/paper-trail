import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { MotionConfig } from "motion/react"

import { REVIEW_KEY } from "@/api/client"
import { readSaved, save } from "@/lib/storage"

type Lang = "en" | "orig"
const LANG_KEY = "paper-trail.lang"
const MOVES_KEY = "paper-trail.moves"

type Prefs = {
  /** "en" shows the plain-English notes; "orig" shows the source language only. */
  lang: Lang
  setLang: (lang: Lang) => void
  /** Whether things move: as the device asks, until the visitor chooses. */
  moves: boolean
  /** The device asks for less motion, and the visitor hasn't chosen yet. */
  movesUnasked: boolean
  setMoves: (moves: boolean) => void
  reviewKey: string
  setReviewKey: (key: string) => void
}

const PrefsContext = createContext<Prefs | null>(null)

/** Per-browser preferences, kept in localStorage. */
export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (readSaved(LANG_KEY) === "orig" ? "orig" : "en"))
  const [chosenMoves, setChosenMoves] = useState(() => readSaved(MOVES_KEY))
  const lessMotion = useMediaQuery("(prefers-reduced-motion: reduce)")
  const moves = chosenMoves ? chosenMoves === "on" : !lessMotion
  const [reviewKey, setKeyState] = useState(() => readSaved(REVIEW_KEY) ?? "")

  const setLang = useCallback((next: Lang) => {
    save(LANG_KEY, next)
    setLangState(next)
  }, [])
  const setMoves = useCallback((next: boolean) => {
    const choice = next ? "on" : "off"
    save(MOVES_KEY, choice)
    setChosenMoves(choice)
  }, [])
  // for the stylesheet; Motion is told by its own MotionConfig
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-still", !moves)
  }, [moves])
  const setReviewKey = useCallback((key: string) => {
    save(REVIEW_KEY, key)
    setKeyState(key)
  }, [])

  const value = useMemo(
    () => ({ lang, setLang, moves, movesUnasked: lessMotion && !chosenMoves, setMoves, reviewKey, setReviewKey }),
    [lang, setLang, moves, lessMotion, chosenMoves, setMoves, reviewKey, setReviewKey],
  )
  return (
    <PrefsContext.Provider value={value}>
      <MotionConfig reducedMotion={moves ? "never" : "always"}>{children}</MotionConfig>
    </PrefsContext.Provider>
  )
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error("usePrefs needs a PrefsProvider")
  return ctx
}
