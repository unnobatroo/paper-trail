import { useQueryClient } from "@tanstack/react-query"

import { api, errorMessage } from "@/api/client"
import { refreshRecord, useMeta } from "@/api/hooks"
import { usePrefs } from "@/lib/prefs"

/** Whether this browser may change anything: only whoever is logged in. */
export function useCanReview(): boolean {
  return usePrefs().account !== ""
}

/** Whether it may also confirm promises and search for evidence. The public site only takes decisions about sources. */
export function useCanChangePromises(): boolean {
  const canReview = useCanReview()
  const meta = useMeta()
  return !!meta.data && !meta.data.sources_only && canReview
}

/** Who is logged in, and the ways in and out. */
export function useLogin() {
  const { account, setAccount } = usePrefs()
  const qc = useQueryClient()
  const keep = (name: string) => {
    setAccount(name)
    refreshRecord(qc) // what was loaded before can be some minutes old
  }
  return {
    account,
    /** What went wrong. Nothing when it worked. */
    logIn: async (name: string, password: string): Promise<string | undefined> => {
      try {
        const { response, error } = await api.POST("/api/login", { body: { name, password } })
        if (!response.ok) return response.status === 401 ? errorMessage(error) : "Couldn’t log in. Try again."
      } catch {
        return "Couldn’t log in. Try again."
      }
      keep(name.trim())
    },
    /** Whether it worked. */
    logOut: async (): Promise<boolean> => {
      // the server has to forget this browser: without it, nobody is told they are logged out
      const done = await api.POST("/api/logout").catch(() => null)
      if (done?.response.ok) keep("")
      else (await import("sonner")).toast.error("Couldn’t log out. Try again.")
      return !!done?.response.ok
    },
  }
}
