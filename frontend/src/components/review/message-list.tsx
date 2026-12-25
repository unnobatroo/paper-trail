import { useStrategyMap } from "@/api/hooks"
import type { Schemas, WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { KINDS } from "@/components/review/reader-desk"
import { ListItem } from "@/components/review/list-item"
import { shown } from "@/lib/rows"
import { StrategyMapContext } from "@/lib/strategy-map"

type Props = { messages: Schemas["ReaderMessageView"][]; rows: WorkspaceRow[]; cursor: number | null; onOpen: (id: number) => void }

/** What readers sent, the newest first, each beside the page of the promise it is about. */
export function MessageList({ messages, rows, cursor, onOpen }: Props) {
  const map = useStrategyMap(rows[0]?.group[0].document_id).data
  return (
    <StrategyMapContext value={map}>
      <ul aria-label="Messages from readers, the newest first" className="pane -mx-2 flex-1 px-2 pt-1 pb-10">
        {messages.map(({ id, kind, promise_id, promise_title, note }) => {
          const { icon: Icon, label } = KINDS[kind]
          const row = rows.find((r) => r.id === promise_id)
          const mention = row && shown(row, row.trail[0]?.commitment.candidate_id ?? undefined)
          return (
            <ListItem
              key={id}
              open={cursor === id}
              onOpen={() => onOpen(id)}
              title={<SourceText>{promise_title}</SourceText>}
              page={mention && { mention, page: mention.source_page, lines: map?.marks.find((m) => m.candidate_id === mention.id)?.boxes ?? [] }}
            >
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Icon className="size-3.75" aria-hidden="true" />{label}</p>
              {note && <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">{note}</p>}
            </ListItem>
          )
        })}
      </ul>
    </StrategyMapContext>
  )
}
