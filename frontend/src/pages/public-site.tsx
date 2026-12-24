import { Suspense, lazy, useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { useLocation, useMatch } from "react-router"

import { Desk } from "@/components/desk/desk"
import { Countdown } from "@/components/front/countdown"
import { LuckyDip } from "@/components/front/lucky-dip"
import { Shelf } from "@/components/front/shelf"
import { PromiseList } from "@/components/list/promise-list"
import { PromisePage } from "@/components/promise/promise-page"
import { ReturningPage } from "@/components/paper/returning-page"
import { Failed, Loading, Lost } from "@/components/site/moment"
import { PaperPlane } from "@/components/site/paper-plane"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { SkipLink } from "@/components/skip-link"
import { Wall } from "@/components/wall/wall"
import { useMeta } from "@/api/hooks"
import { useListFilters } from "@/hooks/use-list-filters"
import { useWayBack } from "@/hooks/use-way-back"
import { usePageScroll } from "@/hooks/use-page-scroll"
import { useSearchText } from "@/hooks/use-search-text"
import { pageHeading, useCameFrom, useFocusAfterNavigation, useSiteNavigation } from "@/hooks/use-site-navigation"
import { useStrategy } from "@/hooks/use-strategy"
import { PROMISES, promisePath } from "@/lib/address"
import { countResults, findPromises, promiseOf, searchIndex, wordsFound } from "@/lib/promises"
import { byTopic } from "@/lib/rows"
import { SiteNavigation } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import { viewOf, type View } from "@/lib/view"
import type { Arrangement } from "@/lib/wall/arrange"

// pages of their own, loaded when someone goes there
const ChangesPage = lazy(() => import("@/components/changes/changes-page").then((m) => ({ default: m.ChangesPage })))
const HowItWorks = lazy(() => import("@/components/how/how-it-works").then((m) => ({ default: m.HowItWorks })))
const AboutPage = lazy(() => import("@/components/about/about-page").then((m) => ({ default: m.AboutPage })))

/** A4, until the map says how tall the strategy's pages are. */
const PAGE_TALL = 1.4167

const TITLES = { front: "Did the city keep its promises?", list: "All promises", changed: "What changed", how: "How it works", about: "About", lost: "Page not found" }

/** The pages anyone can read: the front page, every promise, one promise, what changed, how it works, and who made it. One component, so things travel between them. */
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
        {promises ? promises.length > 0 && (
          <>
            <Shelf promises={promises} />
            <Wall promises={promises} mapComing={mapComing} wanted={arrangement} onArrange={setArrangement} />
            <PaperPlane className="-mt-12" />
            <LuckyDip promises={promises} />
            <Countdown promises={promises} />
          </>
        ) : <p role="status" className="sr-only">Loading the promises…</p>}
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
    about: () => <AboutPage />,
    how: () => (promises ? <HowItWorks promises={promises} /> : waiting),
    lost: () => <Lost />,
  }

  return (
    <MotionConfig reducedMotion="user">
      <SiteNavigation value={go}>
        <StrategyMapContext value={map}>
          <LayoutGroup>
            <div className="flex min-h-dvh flex-col overflow-x-clip" style={{ "--page-tall": map ? map.page_height / map.page_width : PAGE_TALL } as CSSProperties}>
              {/* the address stays as it is, so the link moves the focus itself */}
              <SkipLink href="#content" onClick={(e) => { e.preventDefault(); pageHeading()?.focus() }} />
              <SiteHeader fixed={view !== "front"} view={view} />
              <AnimatePresence mode="popLayout">
                <motion.main key={view} id="content" data-view={view} className="grid grow grid-cols-[minmax(0,1fr)]" animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }}>
                  <Suspense fallback={<Loading />}>{pages[view]()}</Suspense>
                </motion.main>
              </AnimatePresence>
              {flight && <ReturningPage key={flight.promise.id} flight={flight} onLanded={landed} />}
              {(promises || failed || view === "lost" || view === "changed" || view === "about") && <SiteFooter />}
            </div>
          </LayoutGroup>
        </StrategyMapContext>
      </SiteNavigation>
    </MotionConfig>
  )
}
