/** A rectangle on the wall, from its top left corner. In pixels. */
export type Box = { x: number; y: number; width: number; height: number }

export const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
