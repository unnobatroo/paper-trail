import { pageLink } from "@/lib/labels"

type Props = {
  url?: string
  page: number
  /** Inside a sentence. */
  lower?: boolean
}

/** A page of the strategy, as a link that opens the strategy's PDF there when it has an address. */
export function PageLink({ url, page, lower = false }: Props) {
  const href = pageLink(url, page)
  const text = `${lower ? "page" : "Page"} ${page}`
  if (!href) return <span>{text}</span>
  return (
    // small to look at, larger to a fingertip
    <a href={href} target="_blank" rel="noreferrer" className="relative rounded-sm underline decoration-current/35 underline-offset-4 hover:text-foreground hover:decoration-current pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-2.5">
      {text}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
