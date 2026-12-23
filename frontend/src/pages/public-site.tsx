import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { useLocation, useMatch, useNavigate, useNavigationType } from "react-router"

import { Desk } from "@/components/desk/desk"
import { HowItWorks } from "@/components/how/how-it-works"
import { PromiseList } from "@/components/list/promise-list"
import { PromisePage } from "@/components/promise/promise-page"
import { Notice } from "@/components/site/notice"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { SiteLink } from "@/components/site/site-link"
import { Button, buttonVariants } from "@/components/ui/button"
import { Wall } from "@/components/wall/wall"
import { useListFilters } from "@/hooks/use-list-filters"
import { usePageScroll } from "@/hooks/use-page-scroll"
import { useSearchText } from "@/hooks/use-search-text"
import { useStrategy } from "@/hooks/use-strategy"
import { HOME, HOW, PROMISES, promisePath } from "@/lib/address"
import { findPromises, promiseOf, searchIndex, type CityPromise } from "@/lib/promises"
import { SiteNavigation, type Go, type Lifted } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"

type View = "front" | "list" | "promise" | "how"

const viewOf = (path: string): View => (path === HOME ? "front" : path === HOW ? "how" : path.startsWith(`${PROMISES}/`) ? "promise" : "list")

const TITLES = { front: "Did the city keep its promises?", list: "All promises", how: "How it works" }

/** The pages anyone can read: the front page, every promise, one promise, and how it works. One component, so things travel between them. */
export function PublicSite() {
  const { pathname, search } = useLocation()
  const view = viewOf(pathname)
  const id = Number(useMatch(`${PROMISES}/:id`)?.params.id)

  const { promises, map, documents, failed, retry } = useStrategy()
  const { text, setText } = useSearchText(view === "list")
  const { filter, setTopic, showAll } = useListFilters()
  const { go, lifted, typing } = useSiteNavigation(view)
  usePageScroll()

  const promise = promises && promiseOf(promises, id)
  const index = useMemo(() => searchIndex(promises ?? []), [promises])
  const found = findPromises(promises ?? [], index, filter, text)
  // a promise keeps the list's search and filters in its address, for its neighbours and the way back
  const addressOf = (p: CityPromise | undefined) => p && `${promisePath(p.id)}${search}`
  const at = found.findIndex((p) => p.id === promise?.id)

  const title = view === "promise" ? (promise?.title ?? "Promise") : TITLES[view]
  useEffect(() => {
    document.title = `${title} | Paper Trail`
  }, [title])
  useFocusAfterNavigation(pathname, view, typing)

  const waiting = failed ? (
    <Notice title="The promises didn’t load."><Button size="pill" onClick={retry}>Try again</Button></Notice>
  ) : <p role="status" className="sr-only">Loading the promises…</p>

  const pages: Record<View, () => ReactNode> = {
    front: () => (
      <>
        <Desk promises={promises} text={text} onText={setText} onSearch={() => go(text.trim() ? `${PROMISES}?${new URLSearchParams({ q: text.trim() })}` : PROMISES, { typing: true })} />
        {promises ? promises.length > 0 && <Wall promises={promises} /> : waiting}
      </>
    ),
    list: () =>
      promises ? (
        <PromiseList
          promises={promises}
          found={found}
          text={text}
          onText={setText}
          filter={filter}
          onTopic={setTopic}
          onShowAll={() => {
            showAll()
            setText("")
          }}
          addressOf={(p) => addressOf(p)!}
          onOpenFirst={() => found[0] && go(addressOf(found[0])!)}
        />
      ) : <div className="pt-21">{waiting}</div>,
    promise: () =>
      !promises ? <div className="pt-21">{waiting}</div>
      : promise ? (
        <PromisePage
          promise={promise}
          list={`${PROMISES}${search}`}
          previous={addressOf(found[at - 1])}
          next={at < 0 ? undefined : addressOf(found[at + 1])}
          documents={documents ?? {}}
          lifted={lifted}
        />
      ) : (
        <div className="pt-21">
          <Notice as="h1" title="There’s no promise here.">
            <p>The address may be old, or nobody has confirmed this one yet.</p>
            <SiteLink to={PROMISES} className={buttonVariants({ size: "pill" })}>See all promises</SiteLink>
          </Notice>
        </div>
      ),
    how: () => (promises ? <HowItWorks promises={promises} /> : <div className="pt-21">{waiting}</div>),
  }

  return (
    <MotionConfig reducedMotion="user">
      <SiteNavigation value={go}>
        <StrategyMapContext value={map}>
          <LayoutGroup>
            <div className="min-h-dvh overflow-x-clip" style={map && ({ "--page-tall": map.page_height / map.page_width } as CSSProperties)}>
              <SkipLink />
              <SiteHeader fixed={view !== "front"} view={view} />
              <AnimatePresence mode="popLayout">
                <motion.main key={view} data-view={view} exit={{ opacity: 0, transition: { duration: 0.14 } }}>
                  {pages[view]()}
                </motion.main>
              </AnimatePresence>
              {view !== "promise" && (promises || failed) && <SiteFooter />}
            </div>
          </LayoutGroup>
        </StrategyMapContext>
      </SiteNavigation>
    </MotionConfig>
  )
}

const heading = (view?: View) => document.querySelector<HTMLElement>(`main${view ? `[data-view=${view}]` : ""} h1`)

/** Past the header to the page's heading. Not an anchor: the page's address stays as it is. */
function SkipLink() {
  return (
    <a
      href="#content"
      onClick={(e) => {
        e.preventDefault()
        heading()?.focus()
      }}
      className="fixed -top-15 left-4 z-50 rounded-xl bg-foreground px-4 py-2.5 text-background focus:top-2.5"
    >
      Skip to content
    </a>
  )
}

/** Going from one public page to another, and what is taken along. */
function useSiteNavigation(view: View) {
  const navigate = useNavigate()
  const arrivedBy = useNavigationType()
  const [taken, setTaken] = useState<{ lifted?: Lifted; typing?: boolean }>({})

  const go = useCallback<Go>(
    (to, how = {}) => {
      const page = document.querySelector<HTMLElement>(`main[data-view=${view}]`)
      // the page being left keeps its place while it fades, though the window goes back to the top
      if (page && viewOf(new URL(to, location.href).pathname) !== view) page.style.translate = `0 ${-window.scrollY}px`
      window.scrollTo(0, 0)
      setTaken(how)
      void navigate(to)
    },
    [navigate, view],
  )
  // Back and Forward bring nothing along
  return arrivedBy === "PUSH" ? { go, ...taken } : { go }
}

/** After a move focus goes to the new page's heading, or on into the search. On a first visit it stays where the browser puts it. */
function useFocusAfterNavigation(pathname: string, view: View, typing = false) {
  const last = useRef(pathname)
  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    const target = typing ? document.querySelector<HTMLElement>("main[data-view=list] input") : heading(view)
    target?.focus({ preventScroll: true })
  }, [pathname, view, typing])
}
