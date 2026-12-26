import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { checkReviewKey } from "@/api/client"
import { refreshRecord, useMeta } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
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

const REVIEW_KEY_HELP = "Confirming or rejecting anything needs this key. Reading needs nothing."

/** Review key and reading language, both kept in this browser. */
export function SettingsDialog({ open, onOpenChange }: DialogProps) {
  const { lang, setLang, reviewKey, setReviewKey } = usePrefs()
  const meta = useMeta()
  const qc = useQueryClient()
  const [key, setKey] = useState(reviewKey)
  const [problem, setProblem] = useState<string>()
  const [checking, setChecking] = useState(false)

  /** Only a key that opens something is saved. */
  const saveKey = async (next: string) => {
    if (next) {
      setChecking(true)
      const found = await checkReviewKey(next)
      setChecking(false)
      setProblem(found)
      if (found) return
    }
    setReviewKey(next)
    refreshRecord(qc) // what was loaded without the key can be some minutes old
    toast.success(next ? "The key works. It’s saved in this browser." : "Review key cleared")
  }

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
                void saveKey(key.trim())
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
                    aria-describedby={problem ? "review-key-problem review-key-hint" : "review-key-hint"}
                    aria-invalid={!!problem}
                    value={key}
                    onChange={(e) => {
                      setKey(e.target.value)
                      setProblem(undefined)
                    }}
                  />
                  <Button type="submit" disabled={checking}>Save</Button>
                </div>
                {problem && <FieldError id="review-key-problem">{problem}</FieldError>}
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
        </FieldGroup>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
