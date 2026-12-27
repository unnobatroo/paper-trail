import { usePromiseChanges } from "@/api/hooks"
import { ChangeEntry } from "@/components/changes/change-entry"
import { Button } from "@/components/ui/button"

/** What happened to a promise's sources. Without a change there is nothing to tell, so nothing is said. */
export function History({ promiseId }: { promiseId: number }) {
  const { data: changes, isError, refetch } = usePromiseChanges(promiseId)
  if (!isError && !changes?.length) return null
  return (
    <section aria-labelledby="history" className="mt-6">
      <h2 id="history" className="sr-only">History</h2>
      {changes ? (
        <div className="grid gap-5 *:not-first:border-t *:not-first:pt-5">{changes.map((change) => <ChangeEntry key={change.id} change={change} own />)}</div>
      ) : (
        <p role="alert" className="flex flex-wrap items-center gap-3">Couldn’t load the history.<Button variant="secondary" onClick={() => void refetch()}>Try again</Button></p>
      )}
    </section>
  )
}
