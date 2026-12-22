import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

type Props = { error: Error | null; loading: boolean; onOverview: () => void }

/** What stands in for a promise's page while it loads, when it can't be loaded, or when there is none. */
export function NoPromise({ error, loading, onOverview }: Props) {
  if (error) return <Card><p role="alert" className="text-destructive">Could not load the promise: {error.message}</p></Card>
  if (loading) return <Card><p role="status" className="text-muted-foreground">Loading…</p></Card>
  return (
    <Card className="items-start">
      <h1 className="type-title">No confirmed promise here</h1>
      <p className="max-w-prose text-muted-foreground">Nobody has confirmed this promise, or it was rejected since the link was made.</p>
      <Button onClick={onOverview}>See all promises</Button>
    </Card>
  )
}
