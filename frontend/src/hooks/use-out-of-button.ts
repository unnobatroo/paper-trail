import { useState, type CSSProperties, type MouseEvent } from "react"

/** Where the button is, seen from the middle of the window, where the dialog goes. */
function fromMiddle(button: HTMLElement) {
  const { x, y, width, height } = button.getBoundingClientRect()
  return { "--button-x": `${x + width / 2 - window.innerWidth / 2}px`, "--button-y": `${y + height / 2 - window.innerHeight / 2}px` } as CSSProperties
}
const OUT_OF_BUTTON =
  "transition-[opacity,translate,scale] data-starting-style:translate-x-[calc(-50%+var(--button-x))] data-starting-style:translate-y-[calc(-50%+var(--button-y))] data-starting-style:scale-20 data-ending-style:translate-x-[calc(-50%+var(--button-x))] data-ending-style:translate-y-[calc(-50%+var(--button-y))] data-ending-style:scale-20"

/** A sheet of paper is drawn out of the button it is asked for with, and put back into it. For the DialogTrigger and the DialogContent. */
export function useOutOfButton() {
  const [style, setStyle] = useState<CSSProperties>()
  return {
    trigger: { onClick: (e: MouseEvent<HTMLElement>) => setStyle(fromMiddle(e.currentTarget)) },
    content: { style, className: OUT_OF_BUTTON },
  }
}
