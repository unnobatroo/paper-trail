import { useQueryClient } from "@tanstack/react-query"

import { refreshRecord, useMeta } from "@/api/hooks"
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

/** Whether someone is logged in with the review key, or could be. A site that needs none says so; until it has, it most likely does. */
export function useLogin(): { loggedIn: boolean; canLogIn: boolean; logIn: (key: string) => void; logOut: () => void } {
  const { reviewKey, setReviewKey } = usePrefs()
  const qc = useQueryClient()
  const asked = useMeta().data?.review_required !== false
  const keep = (key: string) => {
    setReviewKey(key)
    refreshRecord(qc) // what was loaded before can be some minutes old
  }
  return { loggedIn: asked && reviewKey !== "", canLogIn: asked && reviewKey === "", logIn: keep, logOut: () => keep("") }
}
