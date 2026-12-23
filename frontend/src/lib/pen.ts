/** The pen lying on the front page's desk. Another picture needs its own tip, size and ink: all of it is here. */

import crayon from "@/assets/objects/crayon.webp"

export const PEN = {
  picture: crayon,
  /** How large it lies there, and where its tip is, from the picture's top left corner. In pixels. */
  size: 132,
  tip: { x: 17, y: 119 },
  ink: "var(--grass-7)",
  /** In pixels. */
  strokeWidth: 17,
  tilt: { lying: -14, writing: 8 },
}
