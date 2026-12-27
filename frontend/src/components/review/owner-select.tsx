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

  if (!canChange) return owners.find((o) => o.value === code)!.label
  return (
    <SimpleSelect
      label="Whose job"
      // in the line of the other facts
      short={owners.find((o) => o.value === code)!.label}
      className="-my-1.5 -ml-3.5 border-transparent text-base"
      value={code}
      onChange={(v) =>
        setJurisdiction.mutate(
          { id: commitment.id!, jurisdiction: v },
          { onSuccess: () => toast.success("Owner updated. The next search covers their sites.") },
        )
      }
      options={owners}
    />
  )
}
