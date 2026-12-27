import { Navigate, useLocation, type RouteObject } from "react-router"

import { Failed, Loading } from "@/components/site/moment"
import { ABOUT, CHANGED, HOME, HOW, LOGIN, PROMISES, REVIEW, isOldAddress, movedAddress } from "@/lib/address"
import { PublicSite } from "@/pages/public-site"

/** The addresses of the site. One page holds the public ones, so what is loaded stays when the reader moves. What has a `lazy` is loaded when someone goes there. */
export const ROUTES: RouteObject[] = [
  {
    ErrorBoundary: WholePageBroken,
    children: [
      {
        Component: Public,
        children: [
          { path: HOME, element: null },
          { path: `${PROMISES}/:id?`, element: null },
          {
            ErrorBoundary: Broken,
            children: [
              { path: CHANGED, HydrateFallback: Loading, lazy: async () => ({ Component: (await import("@/components/changes/changes-page")).ChangesPage }) },
              { path: HOW, HydrateFallback: Loading, lazy: async () => ({ Component: (await import("@/components/how/how-it-works")).HowItWorks }) },
              { path: ABOUT, HydrateFallback: Loading, lazy: async () => ({ Component: (await import("@/components/about/about-page")).AboutPage }) },
              { path: LOGIN, HydrateFallback: Loading, lazy: async () => ({ Component: (await import("@/components/login/login-page")).LoginPage }) },
            ],
          },
          // an address this site doesn't know: it says so
          { path: "*", element: null },
        ],
      },
      { path: REVIEW, HydrateFallback: WholePageLoading, lazy: async () => ({ Component: (await import("@/pages/workspace-page")).WorkspacePage }) },
    ],
  },
]

function Public() {
  const { pathname, search } = useLocation()
  // an address from before the pages had paths
  if (pathname === HOME && isOldAddress(search)) return <Navigate to={movedAddress(search)} replace />
  return <PublicSite />
}

function WholePageLoading() {
  return <div className="grid min-h-dvh"><Loading /></div>
}

function WholePageBroken() {
  return <div className="grid min-h-dvh"><Broken /></div>
}

/** A page that couldn't be loaded, or drawn. */
function Broken() {
  return <Failed onRetry={() => location.reload()} />
}
