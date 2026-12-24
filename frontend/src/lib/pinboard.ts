/** The board on which one promise is followed: where its papers hang, and the string between them. */

/** Each paper's place, and where on it the pin sticks: in percent of the board. The string runs from pin to pin, past the text. */
export const PLACES = {
  page: { left: 4, top: 5, width: 33, pin: [35.8, 6.4] },
  audits: { left: 41, top: 7.5, width: 25.6, pin: [65.4, 9] },
  six: { left: 69, top: 34, width: 27, pin: [70.3, 35.4] },
  tender: { left: 33, top: 57, width: 31, pin: [34.1, 58.4] },
  roof: { left: 3.5, top: 74, width: 27, pin: [29.2, 75.4] },
}
export const STOPS = Object.values(PLACES).map(({ pin }) => pin)

/** How low the string hangs in the middle between two pins, in percent of the board. */
const SAG = 2.5

const between = (a: number, b: number, t: number) => a + (b - a) * t

/** The string after a share of its way, in percent of the board: whole from pin to pin, and where its end is now. */
export function pull(share: number) {
  const way = Math.min(Math.max(share, 0), 1) * (STOPS.length - 1)
  const [[x, y]] = STOPS
  const end = { x, y }
  let path = `M${x} ${y}`
  for (let i = 0; i < way; i++) {
    const [[ax, ay], [bx, by]] = STOPS.slice(i)
    const t = Math.min(way - i, 1)
    const [cx, cy] = [(ax + bx) / 2, (ay + by) / 2 + SAG]
    // the part of the curve up to t is a curve of its own
    const [mx, my] = [between(ax, cx, t), between(ay, cy, t)]
    end.x = between(mx, between(cx, bx, t), t)
    end.y = between(my, between(cy, by, t), t)
    path += `Q${mx} ${my} ${end.x} ${end.y}`
  }
  return { path, end }
}
