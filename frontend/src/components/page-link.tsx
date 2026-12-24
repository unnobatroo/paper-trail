import { pageLink } from "@/lib/labels"

type Props = {
  url?: string
  page: number
  prefix?: string
  /** Inside a sentence. */
  lower?: boolean
}

/** A page of the strategy, as a link that opens the strategy's PDF there when it has an address. */
export function PageLink({ url, page, prefix = "", lower = false }: Props) {
  const { href } = pageLink(url, page)
  const text = prefix ? `${prefix}, page ${page}` : `${lower ? "page" : "Page"} ${page}`
  if (!href) return <span>{text}</span>
  return (
    <a href={href} target="_blank" rel="noreferrer" className="rounded-sm underline decoration-current/35 underline-offset-4 hover:text-foreground hover:decoration-current">
      {text}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
