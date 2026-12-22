import { Navigate, Route, Routes, useLocation } from "react-router"

import { PROMISES, REVIEW, movedAddress } from "@/lib/address"
import { WorkspacePage } from "@/pages/workspace-page"

/** The addresses of the site. One page holds them all, so what is loaded stays when the reader moves. */
export function SiteRoutes() {
  return (
    <Routes>
      <Route element={<WorkspacePage />}>
        <Route path={`${PROMISES}/:id?`} element={null} />
        <Route path={REVIEW} element={null} />
      </Route>
      <Route path="*" element={<Moved />} />
    </Routes>
  )
}

/** An address from before the pages had paths, or none this site knows. */
function Moved() {
  return <Navigate to={movedAddress(useLocation().search)} replace />
}
