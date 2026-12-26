import { useState } from "react"
import { toast } from "sonner"

import { useAvailableDocuments, useReviewActions } from "@/api/hooks"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

/** Pick a PDF from the document store and start reading it as a background job. */
export function IngestDialog({ open, onOpenChange }: DialogProps) {
  const available = useAvailableDocuments(open)
  const { ingest } = useReviewActions()
  const [name, setName] = useState("")
  const [title, setTitle] = useState("")
  const [publisher, setPublisher] = useState("")
  const [url, setUrl] = useState("")
  const names = available.data ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent clipAt={26}>
        <DialogHeader>
          <DialogTitle>Read a strategy</DialogTitle>
          <DialogDescription>
            Paper Trail reads the PDF page by page and proposes promises for you to confirm.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            ingest.mutate(
              { name, title: title.trim(), publisher: publisher.trim(), url: url.trim() },
              {
                onSuccess: () => {
                  toast.success("Reading started. It can take a while; progress shows in the header.")
                  onOpenChange(false)
                },
              },
            )
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="doc-name">Document</FieldLabel>
              {names.length ? (
                <SimpleSelect id="doc-name" label="Document" value={name} onChange={setName} options={names.map((n) => ({ value: n, label: n }))} />
              ) : (
                <Input id="doc-name" name="document" placeholder="filename.pdf" value={name} onChange={(e) => setName(e.target.value)} required />
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-title">Title</FieldLabel>
              <Input id="doc-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-publisher">Publisher</FieldLabel>
              <Input id="doc-publisher" name="publisher" autoComplete="organization" value={publisher} onChange={(e) => setPublisher(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="doc-url">Official address (optional)</FieldLabel>
              <Input id="doc-url" name="url" type="url" autoComplete="url" value={url} onChange={(e) => setUrl(e.target.value)} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={ingest.isPending || !name || !title.trim()}>
              Start reading
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
