import { useStrategyMap } from "@/api/hooks"
import type { Schemas, WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { FoldingList } from "@/components/folding-list"
import { ListItem } from "@/components/review/list-item"
import { keptPlace } from "@/lib/places"
import { counted, longDay } from "@/lib/labels"
import { byKind, MESSAGE_KINDS } from "@/lib/message-kinds"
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

const PLACE = keptPlace("review readers")

/** What readers sent, by kind and the newest first, each beside the page of the promise it is about. */
export function MessageList({ messages, loading, rows, cursor, onOpen }: Props) {
  const map = useStrategyMap(rows[0]?.group[0].document_id).data
  return (
    <div ref={PLACE} data-tour="list" className="pane -mx-2 flex-1 px-2 scroll-pt-14 scroll-pb-20 overscroll-contain pt-1 pb-10">
      <p role="status" className={loading ? "p-2.5 text-muted-foreground" : "sr-only"}>{loading ? "Loading…" : `${counted(messages.length, "message")} listed`}</p>
      {!loading && !messages.length && <p className="p-2.5 text-muted-foreground">No message matches your search.</p>}
      {!loading && messages.length > 0 && (
        <StrategyMapContext value={map}>
          <FoldingList
            label="Messages from readers"
            openId={cursor}
            openKey={messages.find((m) => m.id === cursor)?.kind}
            groups={byKind(messages).map(({ kind, messages }) => ({
              key: kind,
              ...MESSAGE_KINDS[kind],
              count: <>{messages.length}<span className="sr-only"> {messages.length === 1 ? "message" : "messages"}</span></>,
              children: (
                <ul>
                  {messages.map(({ id, promise_id, promise_title, note, created_at }) => {
                    const row = rows.find((r) => r.id === promise_id)
                    const mention = row && shown(row, row.trail[0]?.commitment.candidate_id ?? undefined)
                    return (
                      <ListItem
                        key={id}
                        open={cursor === id}
                        onOpen={() => onOpen(id)}
                        title={<SourceText>{promise_title}</SourceText>}
                        page={mention && { mention, page: mention.source_page, topic: row.topic, lines: map?.marks.find((m) => m.candidate_id === mention.id)?.boxes ?? [] }}
                      >
                        <time dateTime={created_at} className="text-sm text-muted-foreground">{longDay(created_at)}</time>
                        {note && <p className="line-clamp-2 text-sm leading-snug text-muted-foreground wrap-anywhere">{note}</p>}
                      </ListItem>
                    )
                  })}
                </ul>
              ),
            }))}
          />
        </StrategyMapContext>
      )}
    </div>
  )
}
