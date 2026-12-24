import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { RouterProvider, createBrowserRouter } from "react-router"

import { PrefsProvider } from "@/lib/prefs"
import { ROUTES } from "@/routes"

const router = createBrowserRouter(ROUTES)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 5_000 },
    // Every failed review action surfaces the API's own message. Visitors change nothing, so
    // what shows it isn't loaded for them.
    mutations: { onError: async (error) => (await import("sonner")).toast.error(error.message) },
  },
})

/** Providers around the site: theme, data cache, router and preferences. */
export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <PrefsProvider>
          {/* a page changes at once: a transition would hold back what is typed and picked */}
          <RouterProvider router={router} useTransitions={false} />
        </PrefsProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
