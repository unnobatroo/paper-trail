import { useLayoutEffect, type RefObject } from "react"

import { plain } from "@/lib/promises"

const WORD = /[^\s\p{Z}\p{P}]+/gu

/** Every place in the elements' text where one of the words stands, however it is written there. */
export function placesOf(words: Set<string>, elements: Iterable<Element>): Range[] {
  const places: Range[] = []
  for (const element of elements) {
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      for (const { 0: word, index } of text.nodeValue!.matchAll(WORD)) {
        if (!words.has(plain(word))) continue
        const place = new Range()
        place.setStart(text, index)
        place.setEnd(text, index + word.length)
        places.push(place)
      }
    }
  }
  return places
}

/**
 * Marks the words a search found, in everything with `data-searched` inside the element. The
 * browser paints them (`::highlight(found)`) and the page stays as it is; one that can't leaves them.
 */
export function useMarkedWords(inside: RefObject<HTMLElement | null>, words: Set<string>, rows: unknown) {
  useLayoutEffect(() => {
    if (!("highlights" in CSS) || !words.size || !inside.current) return
    CSS.highlights.set("found", new Highlight(...placesOf(words, inside.current.querySelectorAll("[data-searched]"))))
    return () => {
      CSS.highlights.delete("found")
    }
    // other rows, other places
  }, [inside, words, rows])
}
