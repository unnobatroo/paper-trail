/** The pen lying on the front page's desk. Another picture needs its own tip, size and ink: all of it is here. */

import highlighter from "@/assets/objects/highlighter.webp"

export const PEN = {
  picture: highlighter,
  /** How large it lies there, and where its tip is, from the picture's top left corner. In pixels. */
  width: 156,
  height: 148,
  tip: { x: 4, y: 143 },
  ink: "var(--mark)",
  /** In pixels. */
  strokeWidth: 24,
  tilt: { lying: -14, writing: 8 },
}
