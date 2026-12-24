import { useEffect, useRef } from "react"

import { useIsMobile } from "@/hooks/use-mobile"

/**
 * Scrolls the open entry of a list into view when it is out of sight, so moving with the keyboard
 * never loses it. Not on a phone, where what is open covers the list.
 */
export function useKeptInView<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null)
  const isMobile = useIsMobile()
  useEffect(() => {
    if (open && !isMobile) ref.current?.scrollIntoView?.({ block: "nearest" })
  }, [open, isMobile])
  return ref
}
