import { toast } from "sonner"

import type { Commitment } from "@/api/client"
import { useMeta, useReviewActions } from "@/api/hooks"
import { SimpleSelect } from "@/components/simple-select"
import { useCanChangePromises } from "@/lib/can-review"

/** Who owns the site a promise is about; the next evidence search covers their pages. */
export function OwnerSelect({ commitment }: { commitment: Commitment }) {
  const { setJurisdiction } = useReviewActions()
  const meta = useMeta()
  const canChange = useCanChangePromises()
  const code = commitment.asset_owner_jurisdiction

  // who can own the work here comes from the language profile; an owner it no longer names
  // still shows, under its code
  const owners = (meta.data?.jurisdictions ?? []).map((j) => ({ value: j.code, label: j.label }))
  if (!owners.some((o) => o.value === code)) owners.push({ value: code, label: code })

  return (
    <SimpleSelect
      label="Whose job"
      disabled={!canChange}
      value={code}
      onChange={(v) =>
        setJurisdiction.mutate(
          { id: commitment.id!, jurisdiction: v },
          { onSuccess: () => toast.success("Owner updated. The next evidence search covers their sites.") },
        )
      }
      options={owners}
    />
  )
}
