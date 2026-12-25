import { useStrategyMap } from "@/api/hooks"
import type { Schemas, WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { ListItem } from "@/components/review/list-item"
import { counted } from "@/lib/labels"
import { MESSAGE_KINDS } from "@/lib/message-kinds"
import { shown } from "@/lib/rows"
import { StrategyMapContext } from "@/lib/strategy-map"

type Props = {
  messages: Schemas["ReaderMessageView"][]
  /** They, or the promises they are about, aren't there yet. */
  loading: boolean
  rows: WorkspaceRow[]
  /** The message open on the desk. */
  cursor: number | null
  onOpen: (id: number) => void
}

/** What readers sent, the newest first, each beside the page of the promise it is about. */
export function MessageList({ messages, loading, rows, cursor, onOpen }: Props) {
  const map = useStrategyMap(rows[0]?.group[0].document_id).data
  return (
    <div className="pane -mx-2 flex-1 scroll-py-2 overscroll-contain px-2 pt-1 pb-10 [mask:linear-gradient(#000_90%,transparent)] compact:[mask:none]">
      <p role="status" className={loading ? "p-2.5 text-muted-foreground" : "sr-only"}>{loading ? "Loading…" : `${counted(messages.length, "message")} listed`}</p>
      {!loading && !messages.length && <p className="p-2.5 text-muted-foreground">No message matches your search.</p>}
      {!loading && messages.length > 0 && (
        <StrategyMapContext value={map}>
          <ul aria-label="Messages from readers, the newest first">
            {messages.map(({ id, kind, promise_id, promise_title, note }) => {
              const { icon: Icon, label } = MESSAGE_KINDS[kind]
              const row = rows.find((r) => r.id === promise_id)
              const mention = row && shown(row, row.trail[0]?.commitment.candidate_id ?? undefined)
              return (
                <ListItem
                  key={id}
                  card
                  open={cursor === id}
                  onOpen={() => onOpen(id)}
                  title={<SourceText>{promise_title}</SourceText>}
                  page={mention && { mention, page: mention.source_page, lines: map?.marks.find((m) => m.candidate_id === mention.id)?.boxes ?? [] }}
                >
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Icon className="size-3.75 shrink-0" aria-hidden="true" />{label}</p>
                  {note && <p className="line-clamp-2 text-sm leading-snug text-muted-foreground wrap-anywhere">{note}</p>}
                </ListItem>
              )
            })}
          </ul>
        </StrategyMapContext>
      )}
    </div>
  )
}
