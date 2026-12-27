import type { ReactNode } from "react"

import { useMeta } from "@/api/hooks"
import { NoteCard } from "@/components/note-card"
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Popover } from "@/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { usePrefs } from "@/lib/prefs"

function Choice({ value, id, children }: { value: string; id: string; children: ReactNode }) {
  return (
    <Field orientation="horizontal">
      <RadioGroupItem value={value} id={id} />
      <FieldLabel htmlFor={id} className="font-normal pointer-coarse:py-3">{children}</FieldLabel>
    </Field>
  )
}

/** The reading language, kept in this browser. */
export function Settings({ trigger }: { trigger: ReactNode }) {
  const { lang, setLang } = usePrefs()
  const meta = useMeta()
  return (
    <Popover>
      {trigger}
      <NoteCard crowded title="Settings">
        <FieldSet>
          <FieldLegend className="sr-only">Reading language</FieldLegend>
          <RadioGroup value={lang} onValueChange={(v) => setLang(v === "orig" ? "orig" : "en")}>
            <Choice value="en" id="lang-en">English reading aid, with the original underneath</Choice>
            <Choice value="orig" id="lang-orig">{meta.data?.language_name || "Original language"} only</Choice>
          </RadioGroup>
        </FieldSet>
        <p className="text-sm text-muted-foreground">This stays in this browser only.</p>
      </NoteCard>
    </Popover>
  )
}
