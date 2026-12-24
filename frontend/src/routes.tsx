import { Suspense, lazy } from "react"
import { Navigate, Route, Routes, useLocation } from "react-router"

import { Loading } from "@/components/site/moment"
import { ABOUT, CHANGED, HOME, HOW, PROMISES, REVIEW, isOldAddress, movedAddress } from "@/lib/address"
import { PublicSite } from "@/pages/public-site"

// what only reviewers need is only loaded for them
const WorkspacePage = lazy(() => import("@/pages/workspace-page").then((m) => ({ default: m.WorkspacePage })))

/** The addresses of the site. One page holds the public ones, so what is loaded stays when the reader moves. */
export function SiteRoutes() {
  const { pathname, search } = useLocation()
  if (pathname === HOME && isOldAddress(search)) return <Moved />
  return (
    <Routes>
      <Route element={<PublicSite />}>
        <Route path={HOME} element={null} />
        <Route path={`${PROMISES}/:id?`} element={null} />
        <Route path={CHANGED} element={null} />
        <Route path={HOW} element={null} />
        <Route path={ABOUT} element={null} />
        {/* an address this site doesn't know: it says so */}
        <Route path="*" element={null} />
      </Route>
      <Route path={REVIEW} element={<Suspense fallback={<div className="grid min-h-dvh"><Loading /></div>}><WorkspacePage /></Suspense>} />
    </Routes>
  )
}

/** An address from before the pages had paths. */
function Moved() {
  return <Navigate to={movedAddress(useLocation().search)} replace />
}
