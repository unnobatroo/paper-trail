import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { BrowserRouter } from "react-router"
import { toast } from "sonner"

import { JobsWatcher } from "@/components/shell/jobs-watcher"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { PrefsProvider } from "@/lib/prefs"
import { SiteRoutes } from "@/routes"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 5_000 },
    // Every failed review action surfaces the API's own message.
    mutations: { onError: (error) => toast.error(error.message) },
  },
})

/** Providers around the single page: theme, data cache, router, preferences and notifications. */
export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <PrefsProvider>
          <TooltipProvider>
            {/* a page changes at once: a transition would let the view transition film the old one twice */}
            <BrowserRouter useTransitions={false}>
              <SiteRoutes />
            </BrowserRouter>
            <JobsWatcher />
            <Toaster />
          </TooltipProvider>
        </PrefsProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
