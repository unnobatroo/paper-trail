import { useMediaQuery } from "@uidotdev/usehooks"

// the same as the `compact` variant in index.css. in rem, so it also holds for larger text
const COMPACT = "(width < 52rem), (height < 31.25rem)"

/** A phone, upright or on its side, a small tablet, or a page zoomed in as far: no room for a list and a detail side by side. */
export const useIsMobile = () => useMediaQuery(COMPACT)
