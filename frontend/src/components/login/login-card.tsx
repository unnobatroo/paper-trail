import { useRef, useState } from "react"
import { EyeIcon, EyeOffIcon, UserRoundIcon } from "lucide-react"
import { useLocation, useNavigate } from "react-router"

import { Clip } from "@/components/site/clip"
import { Explained } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import type { LoginState } from "@/lib/address"
import { useLogin } from "@/lib/can-review"

/** Where a reviewer logs in: a card over the list. An address that leads here opens it, and says where they go on to. */
export function LoginCard() {
  const { logIn } = useLogin()
  const navigate = useNavigate()
  const { pathname, search, state } = useLocation()
  const asked = state as LoginState | null
  const first = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string>()
  const [checking, setChecking] = useState(false)
  const [shown, setShown] = useState(false)
  const [name, setName] = useState({ given: "", family: "" })

  const submit = async (form: FormData) => {
    setChecking(true)
    const wrong = await logIn(`${name.given} ${name.family}`, String(form.get("password")))
    setChecking(false)
    setProblem(wrong)
    // on, or here without asking again
    if (!wrong) void navigate(asked?.to ?? `${pathname}${search}`, { replace: true })
  }

  const edit = (part: Partial<typeof name>) => {
    setProblem(undefined)
    setName({ ...name, ...part })
  }
  const field = { required: true, readOnly: checking, "aria-describedby": problem && "login-problem", onChange: () => setProblem(undefined) }
  return (
    <Popover defaultOpen={asked?.login}>
      <PopoverTrigger render={<Button variant="ghost" />} className="text-[0.9375rem] font-medium pointer-coarse:h-11">
        <UserRoundIcon aria-hidden="true" />
        <span>Log in <span className="narrow:sr-only">to review</span></span>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={14} collisionPadding={10} collisionAvoidance={{ side: "none" }} initialFocus={first} className="w-[min(27rem,100vw-1.25rem)] max-w-none overflow-visible panel p-0 text-foreground">
        <Clip small at={85} />
        <form
          className="grid gap-5 p-6 narrow:p-5"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(new FormData(e.currentTarget))
          }}
        >
          <PopoverTitle className="type-title">Log in</PopoverTitle>
          {/* a password manager keeps one name, so it gets one: what it fills in here goes into the two below */}
          <input name="username" autoComplete="username" tabIndex={-1} aria-hidden="true" value={`${name.given} ${name.family}`.trim()} onChange={(e) => { const [given, ...family] = e.target.value.trim().split(/\s+/); setName({ given, family: family.join(" ") }) }} className="sr-only" />
          <div className="grid grid-cols-2 gap-4 max-[23.4rem]:grid-cols-1 max-[23.4rem]:gap-5">
            <Field>
              <FieldLabel htmlFor="login-given">Name</FieldLabel>
              <Input {...field} ref={first} id="login-given" value={name.given} onChange={(e) => edit({ given: e.target.value })} autoComplete="given-name" autoCapitalize="words" spellCheck={false} maxLength={60} placeholder="Jane" />
            </Field>
            <Field>
              <FieldLabel htmlFor="login-family">Surname</FieldLabel>
              {/* not everyone has one */}
              <Input {...field} required={false} id="login-family" value={name.family} onChange={(e) => edit({ family: e.target.value })} autoComplete="family-name" autoCapitalize="words" spellCheck={false} maxLength={39} placeholder="Doe" />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="login-password">Password</FieldLabel>
            <div className="relative">
              <Input {...field} id="login-password" name="password" type={shown ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" spellCheck={false} maxLength={200} placeholder="Your password" className="pr-11" />
              <Button variant="ghost" size="icon" aria-label={shown ? "Hide password" : "Show password"} title={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 my-auto size-9 text-muted-foreground pointer-coarse:size-11">
                {shown ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
              </Button>
            </div>
          </Field>
          {problem && <FieldError id="login-problem">{problem}</FieldError>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button type="submit" size="pill" className="px-7" disabled={checking}>Log in</Button>
            {/* accounts hold no address to send a new one to */}
            <Explained about="Forgot password" info="Ask Jalol for a new one." className="text-[0.9375rem] text-muted-foreground underline decoration-current/30 underline-offset-3 hover:text-foreground">Forgot password?</Explained>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
