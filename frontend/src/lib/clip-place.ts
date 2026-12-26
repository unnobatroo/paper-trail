/** Along the edge, in percent. Next to each other they are far apart. */
const PLACES = [34, 74, 52, 30, 64, 82, 42]

/** Where the clip sits on the sheet of a promise: another place from one to the next, always the same for each. */
export const clipPlace = (id: number) => PLACES[id % PLACES.length]
