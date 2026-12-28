import { useRef } from "react"
import { LogOutIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { useReaderMessages } from "@/api/reader-messages"
import { LoginCard } from "@/components/login/login-card"
import { StageTabs } from "@/components/review/stage-tabs"
import { Button } from "@/components/ui/button"
import { REVIEW } from "@/lib/address"
import { useLogin } from "@/lib/can-review"
import { cn } from "@/lib/utils"
import { useGo } from "@/lib/site-navigation"

/** The review's steps on the public list, and the way out. Picking one opens its first promise on the desk. A visitor has the way to log in there. */
export function ListSteps({ counts }: { counts: Record<string, number> }) {
  const go = useGo()
  const { account, logOut } = useLogin()
  const on = useMeta().data?.reader_messages
  const messages = useReaderMessages(account).data
  const place = useRef<HTMLDivElement>(null)
  const leave = async () => {
    // the button goes away with the account: the focus goes to what takes its place
    if (await logOut()) requestAnimationFrame(() => place.current?.querySelector("button")?.focus())
  }
  return (
    <div ref={place} className={cn("flex flex-1 items-center gap-2", account ? "min-w-0" : "justify-end")}>
      {account ? (
        <>
          <StageTabs stage="all" counts={counts} inbox={{ shown: on !== false || !!messages?.length, count: messages?.length }} onStage={(stage) => go(`${REVIEW}?stage=${stage}`)} />
          <Button variant="ghost" size="icon-lg" title={`Log out ${account}`} aria-label="Log out" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void leave()}><LogOutIcon aria-hidden="true" /></Button>
        </>
      ) : (
        <LoginCard />
      )}
    </div>
  )
}
