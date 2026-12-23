import { resultWording, type Result } from "@/lib/results"
import { cn } from "@/lib/utils"

const COLOR: Record<Result, string> = {
  done: "bg-(--jade-4) text-(--jade-12)",
  progress: "bg-(--jade-4) text-(--jade-12)",
  review: "bg-(--amber-4) text-(--amber-12)",
  gap: "bg-soft text-muted-foreground",
  unsearched: "bg-soft text-muted-foreground",
}

export function ResultTag({ result, className }: { result: Result; className?: string }) {
  return <span className={cn("rounded-2xl px-3 py-1.25 text-sm font-[570] whitespace-nowrap", COLOR[result], className)}>{resultWording(result).label}</span>
}
