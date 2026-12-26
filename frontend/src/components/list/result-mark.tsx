import { resultWording, type Result } from "@/lib/results"

const COLOR: Record<Result, string> = {
  done: "text-(--jade-11)",
  progress: "text-(--jade-11)",
  reported: "text-(--sky-11)",
  review: "text-(--amber-11)",
  gap: "opacity-45",
  unsearched: "opacity-45",
}

/** A promise's result in a list with a line for each: only its icon, so what it means is said beside it. */
export function ResultMark({ result }: { result: Result }) {
  const Icon = resultWording(result).icon
  return <Icon className={COLOR[result]} aria-hidden="true" />
}
