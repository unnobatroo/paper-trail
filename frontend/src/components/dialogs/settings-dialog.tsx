import { useMeta } from "@/api/hooks"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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

/** The reading language, kept in this browser. */
export function SettingsDialog({ open, onOpenChange }: DialogProps) {
  const { lang, setLang } = usePrefs()
  const meta = useMeta()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent clipAt={68}>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>This stays in this browser only.</DialogDescription>
        </DialogHeader>

        <FieldGroup>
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
