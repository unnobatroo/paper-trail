import { useMeta } from "@/api/hooks"
import { usePrefs } from "@/lib/prefs"

/** Whether this browser may change anything: a deployment that needs a review key needs one saved first. */
export function useCanReview(): boolean {
  const meta = useMeta()
  const { reviewKey } = usePrefs()
  return !!meta.data && (!meta.data.review_required || reviewKey !== "")
}

/** Whether it may also confirm promises and search for evidence. The public site only takes decisions about sources. */
export function useCanChangePromises(): boolean {
  const canReview = useCanReview()
  return !useMeta().data?.sources_only && canReview
}
