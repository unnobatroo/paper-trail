import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import { useLocation, useMatch, useOutlet } from "react-router"

import { Desk } from "@/components/desk/desk"
import { Countdown } from "@/components/front/countdown"
import { LuckyDip } from "@/components/front/lucky-dip"
import { Shelf } from "@/components/front/shelf"
import { PromiseList } from "@/components/list/promise-list"
import { ResultFilter } from "@/components/list/result-filter"
import { ListSteps } from "@/components/review/list-steps"
import { PromisePage } from "@/components/promise/promise-page"
import { ReturningPage } from "@/components/paper/returning-page"
import { Lost } from "@/components/site/lost"
import { Failed, Loading } from "@/components/site/moment"
import { MovementNote } from "@/components/site/movement-choice"
import { PaperPlane } from "@/components/site/paper-plane"
import { SiteFooter } from "@/components/site/site-footer"
import { SiteHeader } from "@/components/site/site-header"
import { SkipLink } from "@/components/skip-link"
import { Wall } from "@/components/wall/wall"
import { useMeta } from "@/api/hooks"
import { useCanReview } from "@/lib/can-review"
import { useListFilters } from "@/hooks/use-list-filters"
import { useWayBack } from "@/hooks/use-way-back"
import { usePageScroll } from "@/hooks/use-page-scroll"
import { useSearchText } from "@/hooks/use-search-text"
import { pageHeading, useCameFrom, useFocusAfterNavigation, useSiteNavigation } from "@/hooks/use-site-navigation"
import { useStrategy } from "@/hooks/use-strategy"
import { PROMISES, promisePath } from "@/lib/address"
import { WRITTEN_FOR, countResults, findPromises, promiseOf, searchIndex, wordsFound } from "@/lib/promises"
import { byTopic } from "@/lib/rows"
import { SiteNavigation } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import { NAMES, sideOf, slides, viewOf, type View } from "@/lib/view"
import { SLIDE } from "@/lib/motion"
import { cn } from "@/lib/utils"
import type { Arrangement } from "@/lib/wall/arrange"

/** Says when logging out failed. Visitors have nothing it could tell them, so it isn’t loaded for them. */
const Toaster = lazy(async () => ({ default: (await import("@/components/ui/sonner")).Toaster }))

/** A4, until the map says how tall the strategy's pages are. */
const PAGE_TALL = 1.4167

const TITLES = { ...NAMES, front: "Did the council keep its promises?", lost: "Page not found" }

/** The address of the list, looking for these words and these results. */
const looksFor = (q: string, results: string[]) => {
  const params = new URLSearchParams([...(q ? [["q", q]] : []), ...results.map((r) => ["record", r])])
  return params.size ? `${PROMISES}?${params}` : PROMISES
}

/** An address's search with these words in it, and everything else as it was. */
const searchFor = (search: string, q: string) => {
  const params = new URLSearchParams(search)
  if ((params.get("q") ?? "") === q) return search
  if (q) params.set("q", q)
  else params.delete("q")
  return params.size ? `?${params}` : ""
}

/** The pages anyone can read: the front page, every promise, one promise, what changed, how it works, and who made it. One component, so things travel between them. */
export function PublicSite() {
  const { pathname, search } = useLocation()
  const view = viewOf(pathname)
  const canReview = useCanReview()
  const id = Number(useMatch(`${PROMISES}/:id`)?.params.id)

  const { promises, map, mapComing, documents, counts: stages, failed, retry } = useStrategy()
  const { text, setText } = useSearchText(view === "list" || view === "promise")
  const { filter, setTopics, setResults, showAll } = useListFilters()
  const promise = promises && promiseOf(promises, id)
  const picked = useMeta().data?.place === WRITTEN_FOR && promises ? promises : []
  // before the way back, which looks where things are on the page returned to
  const holdPlace = usePageScroll(view, !!promises || failed, promise?.id)
  // kept here, so that Back finds the wall as it was left
  const [arrangement, setArrangement] = useState<Arrangement>("pages")
  const { leave, flight, landed } = useWayBack(view, promise)
  const { go, lifted, typing } = useSiteNavigation(view, useCallback(() => { holdPlace(); leave() }, [holdPlace, leave]))
  const cameFrom = useCameFrom(pathname, view)
  const settled = cameFrom === "promise"
  // the menu bar and the desk stay where they are: only the page slides in, from the side it has in the bar
  const comesFrom = cameFrom && slides(cameFrom, view) && sideOf(cameFrom, view)
  // the pages that are loaded when someone goes there
  const loaded = useOutlet(promises)
  const index = useMemo(() => searchIndex(promises ?? []), [promises])
  // what is found follows the typing, and never holds it up
  const looked = useDeferredValue(text)
  const found = useMemo(() => findPromises(promises ?? [], index, filter, looked), [promises, index, filter, looked])
  const counts = useMemo(() => countResults(findPromises(promises ?? [], index, { ...filter, results: [] }, looked)), [promises, index, filter, looked])
  const words = useMemo(() => wordsFound(index, looked), [index, looked])
  // the address follows the typing after a pause, a link has what is typed at once
  const here = searchFor(search, text.trim())
  // a promise keeps the list's search and filters in its address, for its neighbours and the way back
  const addressOf = (id: number) => `${promisePath(id)}${here}`
  const topics = useMeta().data?.topics
  const groups = useMemo(() => byTopic(found.map((p) => p.row), topics ?? []), [found, topics])

  // a promise fills the window, and scrolls in its columns
  const fills = view === "promise" && !!(promise || !(promises || failed))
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
        <Desk promises={promises} found={looked.trim() ? found : undefined} settled={settled} text={text} onText={setText} counts={counts} onSearch={(results) => go(looksFor(text.trim(), results), { typing: true })} />
        {promises ? promises.length > 0 && (
          <>
            <Shelf promises={promises} picked={picked} />
            <Wall promises={promises} mapComing={mapComing} wanted={arrangement} onArrange={setArrangement} />
            <PaperPlane className="-mt-12" />
            <LuckyDip promises={picked} />
            <Countdown promises={picked} />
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
          onTopics={setTopics}
          onResults={setResults}
          counts={counts}
          onShowAll={() => {
            showAll()
            setText("")
          }}
          search={here}
          onOpenFirst={() => {
            const [first] = findPromises(promises, index, filter, text)
            if (first) go(addressOf(first.id))
          }}
          steps={stages && <ListSteps counts={{ ...stages, all: promises.length }} />}
        />
      ) : waiting,
    promise: () =>
      !promises ? waiting
      : promise ? (
        <PromisePage
          promise={promise}
          found={found}
          groups={groups}
          list={`${PROMISES}${here}`}
          addressOf={addressOf}
          text={text}
          onText={setText}
          narrowed={!!looked.trim() || filter.results.length > 0}
          filter={<ResultFilter counts={counts} results={filter.results.map((r) => r.key)} onResults={setResults} />}
          documents={documents ?? {}}
          lifted={lifted}
          mapComing={mapComing}
        />
      ) : <Lost />,
    changed: () => loaded,
    about: () => loaded,
    how: () => (promises ? loaded : waiting),
    lost: () => <Lost coming={mapComing || (!promises && !failed)} />,
  }

  return (
    <SiteNavigation value={go}>
      <StrategyMapContext value={map}>
        <LayoutGroup>
          {/* nothing in flight makes the page longer than its footer, or wider than the window */}
          <div className={cn("group/site flex min-h-dvh flex-col overflow-clip", fills && "roomy:h-dvh")} style={{ "--page-tall": map ? map.page_height / map.page_width : PAGE_TALL } as CSSProperties}>
            {/* the address stays as it is, so the link moves the focus itself */}
            <SkipLink href="#content" onClick={(e) => { e.preventDefault(); pageHeading()?.focus() }} />
            {/* a promise has the whole window, and its own way back */}
            {!fills && <SiteHeader place="fixed" view={view} />}
            <AnimatePresence mode="popLayout">
              <motion.main key={view} id="content" data-view={view} className={cn("grid grow grid-cols-[minmax(0,1fr)]", fills && "roomy:min-h-0 roomy:grid-rows-[minmax(0,1fr)]")} initial={comesFrom ? { opacity: 0, x: comesFrom === "back" ? -32 : 32 } : false} animate={{ opacity: 1, x: 0 }} transition={SLIDE} exit={{ opacity: 0, transition: { duration: 0.14 } }}>
                {pages[view]()}
              </motion.main>
            </AnimatePresence>
            {flight && <ReturningPage key={flight.promise.id} flight={flight} onLanded={landed} />}
            <MovementNote />
            {canReview && <Suspense><Toaster position="top-center" /></Suspense>}
            {!fills && (promises || failed || view === "lost" || view === "changed" || view === "about") && <SiteFooter promises={promises} />}
          </div>
        </LayoutGroup>
      </StrategyMapContext>
    </SiteNavigation>
  )
}
