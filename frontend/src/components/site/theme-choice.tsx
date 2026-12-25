import { flushSync } from "react-dom"
import { useTheme } from "next-themes"
import { Radio } from "@base-ui/react/radio"
import { MoonIcon, SunIcon, SunMoonIcon } from "lucide-react"

import { RadioGroup } from "@/components/ui/radio-group"

const THEMES = [
  { key: "system", label: "Same as my device", icon: SunMoonIcon },
  { key: "light", label: "Light", icon: SunIcon },
  { key: "dark", label: "Dark", icon: MoonIcon },
]

/** The browser fades from the page as it was to the page as it is; one that can't changes it at once. */
const fadeOver = (change: () => void) => (document.startViewTransition ? void document.startViewTransition(() => flushSync(change)) : change())

/** Light, dark, or whatever the device is set to. */
export function ThemeChoice() {
  const { theme = "system", setTheme } = useTheme()
  return (
    <RadioGroup aria-label="Colours" value={theme} onValueChange={(v) => fadeOver(() => setTheme(String(v)))} className="grid w-auto grid-cols-3 gap-0 rounded-full bg-soft p-1 inset-ring inset-ring-border">
      {THEMES.map(({ key, label, icon: Icon }) => (
        <Radio.Root
          key={key}
          value={key}
          aria-label={label}
          title={label}
          className="grid h-10 min-w-10 cursor-pointer place-items-center rounded-full text-muted-foreground outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring data-checked:bg-card data-checked:text-foreground data-checked:shadow-[0_1px_4px_#0003] pointer-coarse:h-11 pointer-coarse:min-w-11"
        >
          <Icon className="size-4.5" strokeWidth={2.2} aria-hidden="true" />
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
