import { useId, useState } from "react"

import type { Candidate, Commitment, Schemas } from "@/api/client"
import { KindIcon } from "@/components/kind-label"
import { SimpleSelect } from "@/components/simple-select"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { KIND_LABEL, KIND_ORDER, displayTitle } from "@/lib/labels"

export type Edit = { kind: Schemas["CandidateType"]; title: string; parentId?: number }

type Props = {
  mention: Candidate
  /** What it can be a part of. */
  commitments: Commitment[]
  /** Whether it may be confirmed at all. */
  confirmable: boolean
  onSave: (edit: Edit) => void
}

/** Confirm a mention with another type, title or place than the ones suggested for it. */
export function EditForm({ mention, commitments, confirmable, onSave }: Props) {
  const [kind, setKind] = useState<string>(mention.suggested_type)
  const [title, setTitle] = useState(displayTitle(mention.normalized_title))
  const [parent, setParent] = useState("0")
  const id = useId()
  return (
    <form
      aria-label="Edit before confirming"
      className="flex flex-col items-start gap-4 rounded-xl bg-soft p-3.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (confirmable && title.trim()) onSave({ kind: kind as Edit["kind"], title: title.trim(), parentId: Number(parent) || undefined })
      }}
    >
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
          <SimpleSelect id={`${id}-type`} label="Type" value={kind} onChange={setKind} options={KIND_ORDER.map((k) => ({ value: k, label: KIND_LABEL[k], icon: <KindIcon kind={k} /> }))} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
          <Input id={`${id}-title`} name="title" placeholder="Plant 500 trees" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-parent`}>Part of</FieldLabel>
          <SimpleSelect
            id={`${id}-parent`}
            label="Part of"
            value={parent}
            onChange={setParent}
            options={[
              { value: "0", label: "— on its own —" },
              ...commitments.map((m) => ({ value: String(m.id), label: `${m.code ? m.code + " · " : ""}${displayTitle(m.title)} [${m.id}]` })),
            ]}
          />
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={!confirmable || !title.trim()}>Save and confirm</Button>
    </form>
  )
}
