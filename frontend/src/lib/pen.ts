/** The pen lying on the front page's desk. Another picture needs its own tip, size and ink: all of it is here. */

import highlighter from "@/assets/objects/highlighter.webp"

export const PEN = {
  picture: highlighter,
  /** How large it lies there, in millimetres, and where its tip is, in percent from the picture's top left corner. */
  width: 95,
  height: 91,
  tip: { x: 2.4, y: 96.6 },
  ink: "var(--mark)",
  /** In pixels. */
  strokeWidth: 20,
  tilt: { lying: -14, writing: 8 },
}
