import { useState } from "react"
import { Navigate, useNavigate } from "react-router"

import { Clip } from "@/components/site/clip"
import { Highlight } from "@/components/site/highlight"
import { Explained } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { REVIEW } from "@/lib/address"
import { useLogin } from "@/lib/can-review"

/** Where a reviewer logs in. Whoever is logged in goes on to the review. */
export function LoginPage() {
  const { account, logIn } = useLogin()
  const navigate = useNavigate()
  const [problem, setProblem] = useState<string>()
  const [checking, setChecking] = useState(false)

  const submit = async (form: FormData) => {
    setChecking(true)
    const wrong = await logIn(String(form.get("username")), String(form.get("password")))
    setChecking(false)
    setProblem(wrong)
    if (!wrong) void navigate(REVIEW, { replace: true })
  }

  if (account) return <Navigate to={REVIEW} replace />
  const field = { required: true, readOnly: checking, "aria-describedby": problem && "login-problem", onChange: () => setProblem(undefined) }
  return (
    <div data-one-screen="" className="mx-auto grid w-full max-w-[31rem] content-center gap-8 px-6 pt-21 pb-9 narrow:px-4.5 narrow:pt-19 narrow:pb-7">
      <h1 tabIndex={-1} className="page-title text-center"><Highlight>Log in</Highlight></h1>
      <form
        className="panel relative grid gap-5 p-7.5 narrow:p-5.5"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(new FormData(e.currentTarget))
        }}
      >
        <Clip at={85} />
        <Field>
          <FieldLabel htmlFor="login-name">Name</FieldLabel>
          <Input {...field} id="login-name" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={100} />
        </Field>
        <Field>
          <FieldLabel htmlFor="login-password">Password</FieldLabel>
          <Input {...field} id="login-password" name="password" type="password" autoComplete="current-password" maxLength={200} />
        </Field>
        {problem && <FieldError id="login-problem">{problem}</FieldError>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button type="submit" size="pill" className="px-7" disabled={checking}>Log in</Button>
          {/* accounts hold no address to send a new one to */}
          <Explained about="Forgot password" info="Ask Jalol for a new one." className="text-[0.9375rem] text-muted-foreground underline decoration-current/30 underline-offset-3 hover:text-foreground">Forgot password?</Explained>
        </div>
        <p className="text-sm text-muted-foreground">Only reviewers need an account.</p>
      </form>
    </div>
  )
}
