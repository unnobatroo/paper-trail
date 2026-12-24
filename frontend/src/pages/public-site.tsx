import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { useLocation, useMatch, useNavigate, useNavigationType } from "react-router"

import { ChangesPage } from "@/components/changes/changes-page"
import { Desk } from "@/components/desk/desk"
import { HowItWorks } from "@/components/how/how-it-works"
import { PromiseList } from "@/components/list/promise-list"
import { PromisePage } from "@/components/promise/promise-page"
import { ReturningPage } from "@/components/paper/returning-page"
import { Failed, Loading, Lost } from "@/components/site/moment"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { Wall } from "@/components/wall/wall"
import { useMeta } from "@/api/hooks"
import { useListFilters } from "@/hooks/use-list-filters"
import { useWayBack } from "@/hooks/use-way-back"
import { usePageScroll } from "@/hooks/use-page-scroll"
import { useSearchText } from "@/hooks/use-search-text"
import { useStrategy } from "@/hooks/use-strategy"
import { CHANGED, HOME, HOW, PROMISES, promisePath } from "@/lib/address"
import { countResults, findPromises, promiseOf, searchIndex, wordsFound } from "@/lib/promises"
import { byTopic } from "@/lib/rows"
import { SiteNavigation, type Go, type Lifted } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import type { Arrangement } from "@/lib/wall/arrange"

/** A4, until the map says how tall the strategy's pages are. */
const PAGE_TALL = 1.4167

type View = "front" | "list" | "promise" | "changed" | "how" | "lost"

const viewOf = (path: string): View => (path === HOME ? "front" : path === CHANGED ? "changed" : path === HOW ? "how" : path === PROMISES ? "list" : path.startsWith(`${PROMISES}/`) ? "promise" : "lost")

const TITLES = { front: "Did the city keep its promises?", list: "All promises", changed: "What changed", how: "How it works", lost: "Page not found" }

/** The pages anyone can read: the front page, every promise, one promise, what changed, and how it works. One component, so things travel between them. */
export function PublicSite() {
  const { pathname, search } = useLocation()
  const view = viewOf(pathname)
  const id = Number(useMatch(`${PROMISES}/:id`)?.params.id)

  const { promises, map, mapComing, documents, failed, retry } = useStrategy()
  const { text, setText } = useSearchText(view === "list")
  const { filter, setTopic, setResult, showAll } = useListFilters()
  const promise = promises && promiseOf(promises, id)
  // before the way back, which looks where things are on the page returned to
  usePageScroll()
  // kept here, so that Back finds the wall as it was left
  const [arrangement, setArrangement] = useState<Arrangement>("pages")
  const { leave, flight, landed } = useWayBack(view, promise)
  const { go, lifted, typing } = useSiteNavigation(view, leave)
  const settled = useCameFrom(view) === "promise"
  const index = useMemo(() => searchIndex(promises ?? []), [promises])
  // what is found follows the typing, and never holds it up
  const looked = useDeferredValue(text)
  const found = useMemo(() => findPromises(promises ?? [], index, filter, looked), [promises, index, filter, looked])
  const counts = useMemo(() => countResults(findPromises(promises ?? [], index, { ...filter, result: null }, looked)), [promises, index, filter, looked])
  const words = useMemo(() => wordsFound(index, looked), [index, looked])
  // a promise keeps the list's search and filters in its address, for its neighbours and the way back
  const addressOf = (id: number) => `${promisePath(id)}${search}`
  const topics = useMeta().data?.topics
  const groups = useMemo(() => byTopic(found.map((p) => p.row), topics ?? []), [found, topics])

  const title = view === "promise" ? (promise?.title ?? (promises ? TITLES.lost : "Promise")) : TITLES[view]
  useEffect(() => {
    document.title = `${title} · Paper Trail`
  }, [title])
  useFocusAfterNavigation(pathname, view, typing)

  const waiting = failed ? <Failed onRetry={retry} /> : <Loading />

  const pages: Record<View, () => ReactNode> = {
    // the question can be read, and typed in, while the promises are on their way
    front: () => failed ? waiting : (
      <>
        <Desk promises={promises} found={looked.trim() ? found : undefined} settled={settled} text={text} onText={setText} onSearch={() => go(text.trim() ? `${PROMISES}?${new URLSearchParams({ q: text.trim() })}` : PROMISES, { typing: true })} />
        {promises ? promises.length > 0 && <Wall promises={promises} mapComing={mapComing} wanted={arrangement} onArrange={setArrangement} /> : <p role="status" className="sr-only">Loading the promises…</p>}
      </>
    ),
    list: () =>
      promises ? (
        <PromiseList
          promises={promises}
          found={found}
          words={words}
          settled={settled}
          text={text}
          onText={setText}
          filter={filter}
          onTopic={setTopic}
          onResult={setResult}
          counts={counts}
          onShowAll={() => {
            showAll()
            setText("")
          }}
          search={search}
          onOpenFirst={() => {
            const [first] = findPromises(promises, index, filter, text)
            if (first) go(addressOf(first.id))
          }}
        />
      ) : waiting,
    promise: () =>
      !promises ? waiting
      : promise ? (
        <PromisePage
          promise={promise}
          found={found}
          groups={groups}
          list={`${PROMISES}${search}`}
          addressOf={addressOf}
          documents={documents ?? {}}
          lifted={lifted}
          mapComing={mapComing}
        />
      ) : <Lost />,
    changed: () => <ChangesPage />,
    how: () => (promises ? <HowItWorks promises={promises} /> : waiting),
    lost: () => <Lost />,
  }

  return (
    <MotionConfig reducedMotion="user">
      <SiteNavigation value={go}>
        <StrategyMapContext value={map}>
          <LayoutGroup>
            <div className="flex min-h-dvh flex-col overflow-x-clip" style={{ "--page-tall": map ? map.page_height / map.page_width : PAGE_TALL } as CSSProperties}>
              <SkipLink />
              <SiteHeader fixed={view !== "front"} view={view} />
              <AnimatePresence mode="popLayout">
                <motion.main key={view} id="content" data-view={view} className="grow" animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }}>
                  {pages[view]()}
                </motion.main>
              </AnimatePresence>
              {flight && <ReturningPage key={flight.promise.id} flight={flight} onLanded={landed} />}
              {(view !== "promise" || !promise) && (promises || failed || view === "lost" || view === "changed") && <SiteFooter />}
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
      className="fixed -top-15 left-4 z-50 rounded-xl bg-foreground px-4 py-2.5 text-background focus:top-2.5 pointer-coarse:py-3 print:hidden"
    >
      Skip to content
    </a>
  )
}

/** The page the visitor was on before this one. */
function useCameFrom(view: View): View | undefined {
  const [step, setStep] = useState<{ to: View; from?: View }>({ to: view })
  if (step.to !== view) setStep({ to: view, from: step.to })
  return step.from
}

/** Going from one public page to another, and what is taken along. */
function useSiteNavigation(view: View, leave: () => void) {
  const navigate = useNavigate()
  const arrivedBy = useNavigationType()
  const [taken, setTaken] = useState<{ lifted?: Lifted; typing?: boolean }>({})

  // one function for good: a new one would draw every row of the list again as it leaves
  const now = useRef({ navigate, view, leave })
  useLayoutEffect(() => {
    now.current = { navigate, view, leave }
  })
  const go = useCallback<Go>(
    (to, how = {}) => {
      const { navigate, view, leave } = now.current
      const page = document.querySelector<HTMLElement>(`main[data-view=${view}]`)
      // the page being left keeps its place while it fades, though the window goes back to the top
      if (page && viewOf(new URL(to, location.href).pathname) !== view) page.style.translate = `0 ${-window.scrollY}px`
      leave()
      window.scrollTo(0, 0)
      setTaken(how)
      void navigate(to)
    },
    [],
  )
  // who goes back before it has faded finds it in its own place again
  useLayoutEffect(() => {
    document.querySelector<HTMLElement>(`main[data-view=${view}]`)?.style.removeProperty("translate")
  }, [view])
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
