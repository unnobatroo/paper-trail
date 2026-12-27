import { useState } from "react"
import { Navigate, useNavigate } from "react-router"

import { checkReviewKey } from "@/api/client"
import { Clip } from "@/components/site/clip"
import { Highlight } from "@/components/site/highlight"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { REVIEW } from "@/lib/address"
import { useLogin } from "@/lib/can-review"

/** Where a reviewer gives the review key. Whoever is logged in, or needs no key, goes on to the review. */
export function LoginPage() {
  const { canLogIn, logIn } = useLogin()
  const navigate = useNavigate()
  const [key, setKey] = useState("")
  const [problem, setProblem] = useState<string>()
  const [checking, setChecking] = useState(false)

  /** Only a key that opens something is saved. */
  const submit = async () => {
    setChecking(true)
    const found = await checkReviewKey(key.trim())
    setChecking(false)
    setProblem(found)
    if (found) return
    logIn(key.trim())
    void navigate(REVIEW, { replace: true })
  }

  if (!canLogIn) return <Navigate to={REVIEW} replace />
  return (
    <div className="mx-auto grid w-full max-w-[31rem] content-center gap-11 px-6 pt-30 pb-17.5 narrow:gap-9 narrow:px-4.5 narrow:pt-23">
      <h1 tabIndex={-1} className="page-title text-center"><Highlight>Log in</Highlight></h1>
      <form
        className="panel relative p-8.5 narrow:p-5.5"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Clip at={66} />
        <Field>
          <FieldLabel htmlFor="review-key">Review key</FieldLabel>
          <Input
            id="review-key"
            type="password"
            required
            readOnly={checking}
            autoComplete="current-password"
            aria-describedby={problem ? "review-key-problem review-key-hint" : "review-key-hint"}
            aria-invalid={!!problem}
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setProblem(undefined)
            }}
          />
          {problem && <FieldError id="review-key-problem">{problem}</FieldError>}
          <FieldDescription id="review-key-hint">For reviewers, who decide what counts. Every promise can be read without it.</FieldDescription>
          <Button type="submit" size="pill" disabled={checking}>Log in</Button>
        </Field>
      </form>
    </div>
  )
}
