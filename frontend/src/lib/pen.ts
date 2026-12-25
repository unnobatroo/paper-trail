/** The pen lying on the front page's desk. Another picture needs its own tip, size and ink: all of it is here. */

import highlighter from "@/assets/objects/highlighter.webp"

export const PEN = {
  picture: highlighter,
  /** How large it lies there, and where its tip is, from the picture's top left corner. In pixels. */
  width: 124,
  height: 118,
  tip: { x: 3, y: 114 },
  ink: "var(--mark)",
  /** In pixels. */
  strokeWidth: 20,
  tilt: { lying: -14, writing: 8 },
}
