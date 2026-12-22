import { useEffect, useRef, type Ref } from "react"
import {
  BanIcon,
  BookOpenIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  CompassIcon,
  InboxIcon,
  InfoIcon,
  KeyboardIcon,
  Loader2Icon,
  ScaleIcon,
  ScanSearchIcon,
  SearchIcon,
  Settings2Icon,
  UploadIcon,
  type LucideIcon,
} from "lucide-react"

import { useMeta } from "@/api/hooks"
import { TONE_INK } from "@/components/tone-badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCanReview } from "@/lib/can-review"
import { inApp } from "@/lib/in-app"
import { STAGE_INFO, type Stage } from "@/lib/labels"
import { cn } from "@/lib/utils"

export type View = "overview" | "commitment" | "review"

type Props = {
  view: View
  onView: (view: View) => void
  stage: string
  counts: Record<string, number>
  onStage: (stage: string) => void
  q: string
  onQ: (q: string) => void
  searchRef: Ref<HTMLInputElement>
  /** What running jobs are doing, shown while there are any. */
  progress: string | null
  ingesting: boolean
  onIngest: () => void
  onIntro: () => void
  onTour: () => void
  onGlossary: () => void
  onShortcuts: () => void
  onSettings: () => void
}

/** Each stage's icon, in the stage's colour: waiting in the inbox, being searched, being judged, done, turned down. */
const STAGE_ICON: Record<Stage, LucideIcon> = {
  confirm: InboxIcon,
  search: ScanSearchIcon,
  review: ScaleIcon,
  done: CircleCheckIcon,
  rejected: BanIcon,
}

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

/** A header action: icon and word where there is room, the icon alone (with the word as its name) where there is not. */
function Action({ icon: Icon, label, ...props }: { icon: LucideIcon; label: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant="ghost" size="sm" title={label} {...props}>
      <Icon data-icon="inline-start" />
      <span className="max-xl:sr-only">{label}</span>
    </Button>
  )
}

/** The two views as links: the page they show is in the address, so each can be shared and bookmarked. */
function ViewLink({ view, current, onView, children }: { view: View; current: View; onView: (v: View) => void; children: React.ReactNode }) {
  const here = view === current
  return (
    <a
      href={`?view=${view}`}
      aria-current={here ? "page" : undefined}
      onClick={inApp(() => onView(view))}
      className={cn(
        "inline-flex items-center rounded-full whitespace-nowrap px-3.5 max-sm:px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        "aria-[current=page]:layer-raised aria-[current=page]:text-foreground",
      )}
    >
      {children}
    </a>
  )
}

/**
 * The top of the page: the two views (what the record says, and the work that builds it), the
 * actions, and in Review the stages a commitment travels: confirm, search, review, done.
 */
export function AppHeader({
  view, onView, stage, counts, onStage, q, onQ, searchRef, progress, ingesting, onIngest, onIntro, onTour, onGlossary, onShortcuts, onSettings,
}: Props) {
  const meta = useMeta()
  const canReview = useCanReview()
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  // on a phone the stages scroll sideways: the one shown is never left under the fade at the edge
  const stageList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    stageList.current?.querySelector("[aria-selected=true]")?.scrollIntoView?.({ block: "nearest", inline: "center" })
  }, [stage, view, counts]) // the counts make the tabs wider when they arrive

  return (
    <header className="layer-panel relative z-20 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 max-md:gap-x-2 max-md:gap-y-2 max-md:px-3 print:hidden">
      <div className="flex items-baseline gap-2 max-md:mr-auto max-md:pl-2">
        <h1 className="type-title">Paper Trail</h1>
        {meta.data?.deployment && <span className="type-label max-lg:hidden">{meta.data.deployment}</span>}
      </div>

      <nav aria-label="Views" data-tour="views" className="max-md:order-2 flex items-center gap-1 rounded-full bg-foreground/5 p-1">
        <ViewLink view="overview" current={view} onView={onView}>Overview</ViewLink>
        <ViewLink view="review" current={view} onView={onView}>Review</ViewLink>
      </nav>

      {/* on a phone these join the bar's own rows: the actions beside the name, the search beside the views */}
      <div className="ml-auto flex items-center gap-1 max-md:contents">
        {progress && (
          <p role="status" className="type-label mr-2 flex items-center gap-1.5 max-md:order-4 max-md:basis-full">
            <Loader2Icon className="size-3.5 text-brand-ink motion-safe:animate-spin" aria-hidden="true" />
            {progress}
          </p>
        )}
        {view === "review" && (
          <search className="relative mr-1 max-md:order-3 max-md:mr-0 max-md:min-w-28 max-md:flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search commitments"
              placeholder="Search…"
              className="layer-raised h-9 w-full rounded-full border-0 pl-9 md:w-44 2xl:w-60"
              value={q}
              onChange={(e) => onQ(e.target.value)}
            />
          </search>
        )}
        <div className="flex items-center gap-1 max-md:order-1">
          {canReview && <Action icon={UploadIcon} label={ingesting ? "Reading…" : "Ingest"} onClick={onIngest} disabled={ingesting} />}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" title="Help" data-tour="help" />}>
              <CircleHelpIcon data-icon="inline-start" />
              <span className="max-xl:sr-only">Help</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={onTour}>
                <CompassIcon />
                Show me around
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onIntro}>
                <InfoIcon />
                What Paper Trail does
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {!!meta.data?.glossary.length && (
                <DropdownMenuItem onClick={onGlossary}>
                  <BookOpenIcon />
                  Glossary
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onShortcuts} className="max-md:hidden">
                <KeyboardIcon />
                Keyboard shortcuts
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Action icon={Settings2Icon} label="Settings" onClick={onSettings} />
        </div>
      </div>

      {/* the stages get a row of their own, so the bar never wraps unpredictably */}
      {view === "review" && (
        <Tabs value={stage} onValueChange={(v) => onStage(String(v))} className="w-full max-md:order-5">
          <div data-tour="stages" className="rounded-xl md:w-fit">
            <TabsList ref={stageList} aria-label="Review stages" className="group-data-horizontal/tabs:h-auto md:flex-wrap max-md:w-full max-md:justify-start max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:pe-8 max-md:scroll-fade-e max-md:[--scroll-fade-size:2rem] max-md:[--scroll-fade-reveal:2rem]">
              {stages.map((s) => {
                const Icon = STAGE_ICON[s]
                return (
                  <TabsTrigger key={s} value={s} title={STAGE_INFO[s].hint}>
                    <Icon aria-hidden="true" className={TONE_INK[STAGE_INFO[s].tone]} />
                    {STAGE_INFO[s].label}{" "}
                    <span className="type-num text-muted-foreground in-data-active:text-brand-ink">{counts[s] ?? 0}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </div>
        </Tabs>
      )}
    </header>
  )
}
