import { useState } from "react"
import { useTheme } from "next-themes"
import { toast } from "sonner"

import { useAvailableDocuments, useMeta, useReviewActions } from "@/api/hooks"
import { InfoTip } from "@/components/info-tip"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { usePrefs } from "@/lib/prefs"

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void }

function Choice({ value, id, children }: { value: string; id: string; children: React.ReactNode }) {
  return (
    <Field orientation="horizontal">
      <RadioGroupItem value={value} id={id} />
      <FieldLabel htmlFor={id} className="font-normal pointer-coarse:py-3">{children}</FieldLabel>
    </Field>
  )
}

/** A decision on many at once, put to the reviewer before it is made. */
export type Question = { title: string; body: string; action: string; reject?: boolean; onConfirm: () => void }

/** Asks before a bulk decision: there is no undo, and one click decides them all. */
export function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  return (
    <Dialog open={question !== null} onOpenChange={(open) => !open && onClose()}>
      {question && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{question.title}</DialogTitle>
            <DialogDescription>{question.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant={question.reject ? "destructive" : "success"}
              onClick={() => {
                question.onConfirm()
                onClose()
              }}
            >
              {question.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}

const REVIEW_KEY_HELP = "Confirming or rejecting anything needs this key. Reading needs nothing."

/** Review key, reading language and colour scheme, all kept in this browser. */
export function SettingsDialog({ open, onOpenChange }: DialogProps) {
  const { lang, setLang, reviewKey, setReviewKey } = usePrefs()
  const { theme = "system", setTheme } = useTheme()
  const meta = useMeta()
  const [key, setKey] = useState(reviewKey)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>These stay in this browser only.</DialogDescription>
        </DialogHeader>

        <FieldGroup>
          {meta.data?.review_required && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setReviewKey(key.trim())
                toast.success(key.trim() ? "Review key saved" : "Review key cleared")
              }}
            >
              <Field>
                <div className="flex items-center gap-1">
                  <FieldLabel htmlFor="review-key">Review key</FieldLabel>
                  <InfoTip about="Review key">{REVIEW_KEY_HELP}</InfoTip>
                </div>
                <span id="review-key-hint" className="sr-only">{REVIEW_KEY_HELP}</span>
                <div className="flex gap-2">
                  <Input
                    id="review-key"
                    type="password"
                    autoComplete="off"
                    aria-describedby="review-key-hint"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                  <Button type="submit">Save</Button>
                </div>
              </Field>
            </form>
          )}

          <FieldSet>
            <FieldLegend variant="label">Reading language</FieldLegend>
            <RadioGroup value={lang} onValueChange={(v) => setLang(v === "orig" ? "orig" : "en")}>
              <Choice value="en" id="lang-en">English reading aid, with the original underneath</Choice>
              <Choice value="orig" id="lang-orig">{meta.data?.language_name || "Original language"} only</Choice>
            </RadioGroup>
          </FieldSet>

          <FieldSet>
            <FieldLegend variant="label">Colour scheme</FieldLegend>
            <RadioGroup value={theme} onValueChange={(v) => setTheme(String(v))}>
              <Choice value="system" id="theme-system">Follow my device</Choice>
              <Choice value="light" id="theme-light">Light</Choice>
              <Choice value="dark" id="theme-dark">Dark</Choice>
            </RadioGroup>
          </FieldSet>
        </FieldGroup>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}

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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Read a strategy</DialogTitle>
          <DialogDescription>
            Paper Trail reads the PDF page by page and proposes commitments for you to confirm.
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

const SHORTCUTS: [string, string][] = [
  ["j  k", "Next and previous row or match"],
  ["c", "Confirm the open commitment, or the open match with the chosen relationship"],
  ["r", "Reject the open commitment or match"],
  ["1–5", "Choose how the open match relates (To review)"],
  ["x", "Select or unselect it for a bulk action"],
  ["s", "Find evidence for it (To search)"],
  ["/", "Go to the search box"],
  ["?", "Show this list"],
]

/** The keyboard shortcuts, because a shortcut nobody can find saves nobody any time. */
export function ShortcutsDialog({ open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>They work when no dialog is open and you are not typing.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-4 gap-y-2 type-body">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt className="flex gap-1">
                {keys.split("  ").map((k) => (
                  <kbd key={k} className="layer-raised rounded-md px-2 py-0.5 type-num">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}

/** The terms and codes used in the source documents, in plain words. */
export function GlossaryDialog({ open, onOpenChange }: DialogProps) {
  const meta = useMeta()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle>Glossary</DialogTitle>
          <DialogDescription>Words and codes you will meet in the strategy.</DialogDescription>
        </DialogHeader>
        {/* focusable, so it can be scrolled from the keyboard in every browser */}
        <section aria-label="Terms" tabIndex={0} className="scroll-fade max-h-[60dvh] overflow-y-auto rounded-md pr-4 outline-none focus-visible:ring-2 focus-visible:ring-ring [--scroll-fade-size:1.25rem]">
          <dl className="grid grid-cols-[fit-content(40%)_minmax(0,1fr)] gap-x-4 gap-y-2 type-body">
            {meta.data?.glossary.map((g) => (
              <div key={g.term} className="contents">
                <dt className="font-medium">{g.term}</dt>
                <dd>{g.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
