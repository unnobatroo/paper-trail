import { useState } from "react"
import { useTheme } from "next-themes"
import { toast } from "sonner"

import { useMeta } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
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
