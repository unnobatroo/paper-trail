"""what official pages say about the commitments: the sources we search, the passages found there,
the links between passages and commitments, and the money and contracts the passages name.

once a person has decided on a link, a later search can't change its passage, score or money
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DBAPIError

from ..domain.enums import (
    ArtifactStatus,
    ChangeKind,
    EvidencePolarity,
    RelationshipType,
    ReviewStatus,
)
from ..domain.models import (
    BudgetRecord,
    Change,
    EvidenceItem,
    EvidenceLink,
    ImplementationArtifact,
    OfficialSource,
    ReaderMessage,
    SourceCopy,
)
from ..sources.web_search import address
from .database import Repo, allow_writes, as_json
from .mapping import ARTIFACT_RANK, POLARITY_STATUS, published, to_link, to_model

# sql: which evidence `e` gets a saved copy. a person accepted it, and not as unrelated: that
# proves nothing about its commitment
_WORTH_A_COPY = """EXISTS (SELECT 1 FROM links l
    WHERE l.evidence_id = e.id AND l.review_status = 'accepted'
    AND l.relationship IS DISTINCT FROM 'probably_unrelated')"""

# sql: whether a page is one of the municipality's own progress reports. pages are saved without
# the #page=17 a source's address can end in
_PROGRESS_REPORT = """EXISTS (SELECT 1 FROM official_sources s
    WHERE s.progress_report AND split_part(s.url, '#', 1) = {url}) AS progress_report"""
_EVIDENCE = f"SELECT e.*, {_PROGRESS_REPORT.format(url='e.url')} FROM evidence e"

# sql: a person confirmed direct evidence for one of the commitments {ids}, which a done mark needs
_HAS_DIRECT = """EXISTS (SELECT 1 FROM links l
    WHERE l.commitment_id = ANY({ids}) AND l.review_status = 'accepted'
    AND coalesce(l.relationship, l.suggested_relationship) = 'direct_implementation')"""

# sql: a done mark is about a whole promise, so all its commitments {ids} carry it. take it off them
# when no direct evidence backs any of them any more, and say so once on the public record. for
# whatever takes a source away, in the same transaction
CLEAR_UNBACKED_DONE = f"""
    WITH cleared AS (
        UPDATE commitments SET done_at = NULL
        WHERE id = ANY({{ids}}) AND done_at IS NOT NULL AND NOT {_HAS_DIRECT}
        RETURNING id, title)
    INSERT INTO changes(commitment_id, commitment_title, kind)
    SELECT id, title, 'done_withdrawn' FROM cleared ORDER BY id LIMIT 1"""


_INSERT_EVIDENCE = """
    INSERT INTO evidence(commitment_id, url, title, publisher, published_on, snippet,
        organisations, locations, dates_mentioned, status_hint, status_excerpt,
        polarity, flags, procurement_ids, parcels)
    VALUES (:commitment_id, :url, :title, :publisher, :published_on, :snippet,
        :orgs, :locs, :dates, :hint, :excerpt,
        :polarity, :flags, :ids, :parcels)"""


def _evidence_values(ev: EvidenceItem) -> dict:
    return {
        "commitment_id": ev.commitment_id, "url": ev.url, "title": ev.title,
        "publisher": ev.publisher,
        "published_on": ev.published_on.isoformat() if ev.published_on else None,
        "snippet": ev.snippet, "orgs": as_json(ev.organisations),
        "locs": as_json(ev.locations), "dates": as_json(ev.dates_mentioned),
        "hint": ev.status_hint.value, "excerpt": ev.status_excerpt,
        "polarity": ev.polarity.value, "flags": as_json(ev.flags),
        "ids": as_json(ev.procurement_ids), "parcels": as_json(ev.parcels)}


class AlreadyThere(Exception):
    """this page is a source of the promise, or a suggestion for it, already"""


class MessageGone(Exception):
    """somebody else has dealt with the reader's message"""


class EvidenceRepository(Repo):
    # what a search needs to know about the strategies and commitments

    def strategy_urls(self) -> list[str]:
        """where the strategies themselves were read from: never evidence of themselves"""
        return [row["url"] for row in self._all("SELECT url FROM documents WHERE url <> ''")]

    def strategy_titles(self) -> list[str]:
        """the title of everything read from the strategies, decided or not. it shows which words
        every commitment uses, and so which words tell one from another"""
        rows = self._all("SELECT normalized_title FROM candidates")
        return [row["normalized_title"] for row in rows]

    def strategy_quote(self, commitment_id: int) -> str:
        """the sentence of the strategy the commitment was read from, word for word"""
        row = self._one("""
            SELECT p.source_excerpt FROM commitments c
            JOIN candidates p ON p.id = c.candidate_id
            WHERE c.id = :id""", id=commitment_id)
        return (row["source_excerpt"] or "").strip() if row else ""

    def set_checkable(self, commitment_id: int, checkable: float) -> None:
        self._exec("UPDATE commitments SET checkable = :p WHERE id = :id",
                   id=commitment_id, p=checkable)

    def mark_searched(self, commitment_id: int) -> None:
        """the search finished for this commitment, whatever it found"""
        self._exec("UPDATE commitments SET searched_at = now() WHERE id = :id", id=commitment_id)

    # official sources: the sites and pages we search

    def official_sources(self) -> list[OfficialSource]:
        rows = self._all("SELECT * FROM official_sources ORDER BY sort_order, id")
        return [to_model(OfficialSource, row) for row in rows]

    def upsert_official_source(self, src: OfficialSource) -> None:
        # a source found again without an owner or the report mark keeps the one it had
        self._exec("""
            INSERT INTO official_sources(url, title, publisher, sort_order, jurisdiction,
                progress_report)
            VALUES (:url, :title, :publisher, :sort_order, :j, :report)
            ON CONFLICT(url) DO UPDATE SET title=excluded.title, publisher=excluded.publisher,
                sort_order=excluded.sort_order,
                jurisdiction=COALESCE(excluded.jurisdiction, official_sources.jurisdiction),
                progress_report=excluded.progress_report OR official_sources.progress_report""",
                   url=src.url, title=src.title, publisher=src.publisher,
                   sort_order=src.sort_order, j=src.jurisdiction or None,
                   report=src.progress_report)

    # evidence: one passage from one page, for one commitment

    def add_evidence(self, ev: EvidenceItem) -> int:
        """its id. a page found again for the same commitment gets the new passage"""
        with self._engine.begin() as conn:
            conn.execute(text(f"""{_INSERT_EVIDENCE}
                ON CONFLICT(commitment_id, url) DO UPDATE SET snippet=excluded.snippet,
                    organisations=excluded.organisations, locations=excluded.locations,
                    dates_mentioned=excluded.dates_mentioned, status_hint=excluded.status_hint,
                    status_excerpt=excluded.status_excerpt, polarity=excluded.polarity,
                    flags=excluded.flags, procurement_ids=excluded.procurement_ids,
                    parcels=excluded.parcels
                WHERE NOT EXISTS (SELECT 1 FROM links l
                    WHERE l.evidence_id = evidence.id AND l.review_status != 'unreviewed')"""),
                _evidence_values(ev))
            return conn.execute(text("SELECT id FROM evidence WHERE commitment_id=:c AND url=:u"),
                                {"c": ev.commitment_id, "u": ev.url}).scalar_one()

    def evidence(self, evidence_id: int) -> EvidenceItem | None:
        row = self._one(f"{_EVIDENCE} WHERE e.id=:id", id=evidence_id)
        return to_model(EvidenceItem, row) if row else None

    def evidence_many(self, ids: list[int]) -> dict[int, EvidenceItem]:
        if not ids:
            return {}
        rows = self._all(f"{_EVIDENCE} WHERE e.id IN :ids", ids=list(ids))
        return {row["id"]: to_model(EvidenceItem, row) for row in rows}

    def reviewed_evidence_id(self, commitment_id: int, url: str) -> int | None:
        """the evidence from this page, when a person already decided on it"""
        row = self._one("""
            SELECT e.id FROM evidence e
            JOIN links l ON l.evidence_id = e.id
            WHERE e.commitment_id=:c AND e.url=:u AND l.review_status != 'unreviewed'
            LIMIT 1""", c=commitment_id, u=url)
        return row["id"] if row else None

    # source copies: a confirmed source's page, kept on the Wayback Machine

    def evidence_to_copy(self, evidence_id: int) -> EvidenceItem | None:
        """the evidence, when it is worth a copy"""
        row = self._one(f"""
            SELECT * FROM evidence e WHERE id=:id AND {_WORTH_A_COPY}""", id=evidence_id)
        return to_model(EvidenceItem, row) if row else None

    def source_copies(self, evidence_ids: list[int]) -> dict[int, SourceCopy]:
        if not evidence_ids:
            return {}
        rows = self._all("SELECT * FROM source_copies WHERE evidence_id IN :ids",
                         ids=list(evidence_ids))
        return {row["evidence_id"]: to_model(SourceCopy, row) for row in rows}

    def copies_of(self, url: str) -> list[str]:
        """the newest copies stored for this page, whichever commitment it was confirmed for"""
        rows = self._all("""
            SELECT DISTINCT c.url, c.captured_at FROM source_copies c
            JOIN evidence e ON e.id = c.evidence_id
            WHERE e.url = :url ORDER BY c.captured_at DESC LIMIT 3""", url=url)
        return [row["url"] for row in rows]

    def put_source_copy(self, evidence_id: int, copy: SourceCopy) -> None:
        """a copy without the quote never replaces one that has it"""
        self._exec("""
            INSERT INTO source_copies(evidence_id, url, captured_at, has_quote)
            VALUES (:e, :url, :at, :has_quote)
            ON CONFLICT(evidence_id) DO UPDATE SET url=excluded.url,
                captured_at=excluded.captured_at, has_quote=excluded.has_quote
            WHERE excluded.has_quote OR NOT source_copies.has_quote""",
                   e=evidence_id, url=copy.url, at=copy.captured_at, has_quote=copy.has_quote)

    def without_copy(self, limit: int) -> list[int]:
        """evidence worth a copy that has none, the least often tried first: pages that can't
        be archived mustn't keep the others waiting"""
        rows = self._all(f"""
            SELECT e.id FROM evidence e
            WHERE {_WORTH_A_COPY}
            AND NOT EXISTS (SELECT 1 FROM source_copies c WHERE c.evidence_id = e.id)
            ORDER BY (SELECT count(*) FROM jobs j WHERE j.kind = 'save_copy'
                AND j.payload->>'evidence_id' = e.id::text), e.id
            LIMIT :limit""", limit=limit)
        return [row["id"] for row in rows]

    # links: the suggestion that a passage says something about a commitment, and the decision

    def add_link(self, link: EvidenceLink) -> int:
        """its id. a link nobody decided on yet gets the new score and reasons"""
        features = link.features
        values = {
            "c": link.commitment_id, "e": link.evidence_id, "score": link.score,
            "sim": features.semantic_similarity, "orgs": as_json(features.shared_organisations),
            "locs": as_json(features.shared_locations), "dates": as_json(features.shared_dates),
            "rel": link.suggested_relationship.value, "reasons": as_json(link.reasons)}
        with self._engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO links(commitment_id, evidence_id, score, similarity,
                    shared_organisations, shared_locations, shared_dates,
                    suggested_relationship, reasons)
                VALUES (:c, :e, :score, :sim, :orgs, :locs, :dates, :rel, :reasons)
                ON CONFLICT(commitment_id, evidence_id) DO UPDATE SET score=excluded.score,
                    similarity=excluded.similarity,
                    shared_organisations=excluded.shared_organisations,
                    shared_locations=excluded.shared_locations,
                    shared_dates=excluded.shared_dates,
                    suggested_relationship=excluded.suggested_relationship,
                    reasons=excluded.reasons
                WHERE links.review_status = 'unreviewed'"""), values)
            return conn.execute(text("""
                SELECT id FROM links WHERE commitment_id=:c AND evidence_id=:e"""),
                {"c": link.commitment_id, "e": link.evidence_id}).scalar_one()

    def links(self, status: ReviewStatus | None = None) -> list[EvidenceLink]:
        where = " WHERE review_status=:s" if status else ""
        rows = self._all(f"SELECT * FROM links{where} ORDER BY score DESC",
                         s=status and status.value)
        return [to_link(row) for row in rows]

    def links_for(self, commitment_id: int) -> list[EvidenceLink]:
        rows = self._all("SELECT * FROM links WHERE commitment_id=:c ORDER BY score DESC",
                         c=commitment_id)
        return [to_link(row) for row in rows]

    def link(self, link_id: int) -> EvidenceLink | None:
        row = self._one("SELECT * FROM links WHERE id=:id", id=link_id)
        return to_link(row) if row else None

    def links_to(self, urls: list[str], commitment_ids: list[int]) -> list[EvidenceLink]:
        """how the page at these addresses is linked to the commitments already: what is
        published first, what waits for a decision last"""
        with self._engine.begin() as conn:
            return self._links_to(conn, urls, commitment_ids)

    def _links_to(self, conn: Connection, urls: list[str],
                  commitment_ids: list[int]) -> list[EvidenceLink]:
        rows = conn.execute(text("""
            SELECT l.*, e.url FROM links l JOIN evidence e ON e.id = l.evidence_id
            WHERE l.commitment_id = ANY(:ids)
            ORDER BY l.review_status = 'unreviewed', l.review_status <> 'accepted',
                     l.relationship IS NOT DISTINCT FROM 'probably_unrelated', l.id"""),
            {"ids": commitment_ids}).mappings()
        wanted = {address(url) for url in urls}
        return [to_link(row) for row in rows if address(row["url"]) in wanted]

    def add_from_reader(self, message: ReaderMessage, ev: EvidenceItem,
                        relationship: RelationshipType, promise: list[int]) -> int:
        """what a person confirmed on the page a reader sent: the source, already decided on, its
        entry on the public record, and the message gone, or none of it. gives the link's id.
        `promise`: all its commitments"""
        with self._engine.begin() as conn:
            allow_writes(conn)
            # two clicks at once, or two messages with the same link, take turns here. locked before
            # the message, as merging duplicates does
            conn.execute(text("""
                SELECT 1 FROM commitments WHERE id = ANY(:ids) ORDER BY id
                FOR NO KEY UPDATE"""), {"ids": promise})
            # merging duplicates may have moved it to another commitment while the page was read
            if not conn.execute(text("""
                    DELETE FROM reader_messages WHERE id = :id AND commitment_id = :c"""),
                    {"id": message.id, "c": ev.commitment_id}).rowcount:
                raise MessageGone
            if self._links_to(conn, [ev.url, message.url or ""], promise):
                raise AlreadyThere
            evidence_id = conn.execute(
                text(f"{_INSERT_EVIDENCE} ON CONFLICT DO NOTHING RETURNING id"),
                _evidence_values(ev)).scalar()
            if evidence_id is None:  # a search has just found it as well
                raise AlreadyThere
            # shortcut: sums and contract numbers in the passage don't count as the promise's budget
            # or contracts, until the public site's login may insert into those tables
            # nothing suggested this one. the column can't be empty, so it says what the person did
            link_id = conn.execute(text("""
                INSERT INTO links(commitment_id, evidence_id, suggested_relationship, reasons,
                    relationship, review_status, decided_at)
                VALUES (:c, :e, :r, :reasons, :r, 'accepted', now()) RETURNING id"""),
                {"c": ev.commitment_id, "e": evidence_id, "r": relationship.value,
                 "reasons": as_json(["a reader sent this page"])}).scalar_one()
            self._record_change(conn, evidence_id, None, relationship, None)
            return link_id

    def decide_link(self, link_id: int, status: ReviewStatus,
                    relationship: RelationshipType | None = None,
                    reason: str | None = None, promise: list[int] | None = None) -> None:
        """save a person's decision, and what it changes on the public record. accepted without a
        relationship, it keeps the one a person chose before, else takes the suggested one. a
        reason is kept only with a correction. `promise`: the commitments that share a done mark
        with this link's, none unless given"""
        with self._engine.begin() as conn:
            allow_writes(conn)
            # the commitments first, as in set_done: no mark is set on a source being withdrawn
            conn.execute(text("""
                SELECT 1 FROM commitments WHERE id = ANY(:promise)
                OR id = (SELECT commitment_id FROM links WHERE id=:id)
                ORDER BY id FOR NO KEY UPDATE"""), {"id": link_id, "promise": promise or []})
            # locked, so two decisions at once can't both start from the same old state
            old = conn.execute(text("SELECT * FROM links WHERE id=:id FOR UPDATE"),
                               {"id": link_id}).mappings().first()
            if old is None:
                return
            if status == ReviewStatus.ACCEPTED and relationship is None:
                relationship = RelationshipType(old["relationship"]
                                                or old["suggested_relationship"])
            # add_budget takes the same lock, so no money can be added while this is being saved
            self._lock(conn, f"budget:{old['evidence_id']}")
            # changing only the relationship keeps the date: the evidence isn't new because of it
            new = conn.execute(text("""
                UPDATE links SET review_status=:s, relationship=:r,
                    decided_at=CASE WHEN review_status=:s THEN decided_at ELSE now() END
                WHERE id=:id RETURNING *"""),
                {"s": status.value, "r": relationship.value if relationship else None,
                 "id": link_id}).mappings().one()
            self._record_change(conn, old["evidence_id"], published(old), published(new), reason)
            conn.execute(text(CLEAR_UNBACKED_DONE.format(ids=":ids")),
                         {"ids": [old["commitment_id"], *(promise or [])]})

    def set_done(self, commitment_ids: list[int], done: bool,
                 reason: str | None = None) -> datetime | None:
        """mark a promise, given as all its commitments, as done or take that back, and put it on
        the public record once. gives the date of the mark; one set again keeps its first. None
        after marking means that none of them has confirmed direct evidence"""
        change = (f"""SET done_at = now() WHERE {_HAS_DIRECT.format(ids=":ids")} AND NOT EXISTS (
                      SELECT 1 FROM commitments WHERE id = ANY(:ids) AND done_at IS NOT NULL)"""
                  if done else "SET done_at = NULL WHERE done_at IS NOT NULL")
        kind = ChangeKind.MARKED_DONE if done else ChangeKind.DONE_WITHDRAWN
        ids = {"ids": commitment_ids}
        with self._engine.begin() as conn:
            allow_writes(conn)
            conn.execute(text("""
                SELECT 1 FROM commitments WHERE id = ANY(:ids) ORDER BY id
                FOR NO KEY UPDATE"""), ids)
            conn.execute(text(f"""
                WITH changed AS (
                    UPDATE commitments {change} AND id = ANY(:ids) RETURNING id, title)
                INSERT INTO changes(commitment_id, commitment_title, kind, reason)
                SELECT id, title, :kind, :reason FROM changed ORDER BY id LIMIT 1"""),
                {**ids, "kind": kind.value,
                 "reason": (reason or None) if kind.is_correction else None})
            return conn.execute(text("""
                SELECT max(done_at) FROM commitments WHERE id = ANY(:ids)"""), ids).scalar_one()

    # changes: what readers saw happen to the sources and the done marks, never edited afterwards

    def _record_change(self, conn: Connection, evidence_id: int, before: RelationshipType | None,
                       after: RelationshipType | None, reason: str | None) -> None:
        kind = ChangeKind.between(before, after)
        if kind is None:
            return
        conn.execute(text("""
            INSERT INTO changes(commitment_id, commitment_title, evidence_id, source_title,
                source_url, kind, relationship_before, relationship_after, reason)
            SELECT c.id, c.title, e.id, e.title, e.url, :kind, :before, :after, :reason
            FROM evidence e JOIN commitments c ON c.id = e.commitment_id
            WHERE e.id = :e"""),
            {"e": evidence_id, "kind": kind.value, "before": before and before.value,
             "after": after and after.value,
             "reason": (reason or None) if kind.is_correction else None})

    def changes(self, commitment_ids: list[int] | None = None,
                limit: int | None = None) -> list[Change]:
        """the newest first, of these commitments or of all"""
        where = "" if commitment_ids is None else " WHERE commitment_id = ANY(:ids)"
        report = _PROGRESS_REPORT.format(url="c.source_url")
        with self._engine.begin() as conn:
            rows = conn.execute(text(f"""
                SELECT c.*, {report} FROM changes c{where}
                ORDER BY happened_at DESC, id DESC LIMIT :limit"""),
                {"ids": commitment_ids, "limit": limit}).mappings().all()
        return [to_model(Change, row) for row in rows]

    # budgets: the money a passage names

    def add_budget(self, budget: BudgetRecord) -> int | None:
        """its id, or None when a person decided on the evidence in the meantime"""
        try:
            return self._insert_budget(budget)
        except DBAPIError as exc:
            # PTR01 is our own database trigger refusing money on decided evidence (013)
            if getattr(exc.orig, "sqlstate", None) == "PTR01":
                return None
            raise

    def _insert_budget(self, budget: BudgetRecord) -> int:
        values = {"e": budget.evidence_id, "kind": budget.kind.value, "raw": budget.amount_raw,
                  "year": budget.fiscal_year, "desc": budget.description, "cur": budget.currency}
        with self._engine.begin() as conn:
            # a second search finds the same sum again: don't store it twice
            self._lock(conn, f"budget:{budget.evidence_id}")
            found = conn.execute(text("""
                SELECT id FROM budgets
                WHERE evidence_id=:e AND kind=:kind AND amount_raw=:raw
                AND fiscal_year IS NOT DISTINCT FROM :year AND description=:desc
                AND currency=:cur"""), values).scalar()
            if found:
                return found
            return conn.execute(text("""
                INSERT INTO budgets(evidence_id, kind, amount_huf, amount_raw, fiscal_year,
                    description, source_url, currency, amount_native)
                VALUES (:e, :kind, :huf, :raw, :year, :desc, :url, :cur, :native)
                RETURNING id"""),
                {**values, "huf": budget.amount_huf, "url": budget.source_url,
                 "native": budget.amount_native}).scalar_one()

    def budgets_for_evidence(self, evidence_id: int) -> list[BudgetRecord]:
        rows = self._all("SELECT * FROM budgets WHERE evidence_id=:e ORDER BY id", e=evidence_id)
        return [to_model(BudgetRecord, row) for row in rows]

    def budgets_many(self, evidence_ids: list[int]) -> dict[int, list[BudgetRecord]]:
        if not evidence_ids:
            return {}
        rows = self._all("SELECT * FROM budgets WHERE evidence_id IN :ids ORDER BY id",
                         ids=list(evidence_ids))
        return _by_evidence(rows, BudgetRecord)

    # artifacts: public contracts, known by their procurement number. one contract can appear in
    # the evidence of many commitments

    def link_artifact(self, procurement_id: str, evidence_id: int,
                      polarity: EvidencePolarity) -> ImplementationArtifact:
        """note that a passage names this contract, and what it says happened to it"""
        status = POLARITY_STATUS[polarity]
        with self._engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO implementation_artifacts(procurement_id) VALUES (:p)
                ON CONFLICT(procurement_id) DO NOTHING"""), {"p": procurement_id})
            row = conn.execute(text("""
                SELECT * FROM implementation_artifacts WHERE procurement_id=:p FOR UPDATE"""),
                {"p": procurement_id}).mappings().one()
            # it can only get worse: active -> amended -> terminated
            if ARTIFACT_RANK[status] > ARTIFACT_RANK[ArtifactStatus(row["status"])]:
                row = conn.execute(text("""
                    UPDATE implementation_artifacts SET status=:s, status_evidence_id=:e,
                        updated_at=CURRENT_TIMESTAMP
                    WHERE id=:id RETURNING *"""),
                    {"s": status.value, "e": evidence_id, "id": row["id"]}).mappings().one()
            conn.execute(text("""
                INSERT INTO artifact_evidence(artifact_id, evidence_id) VALUES (:a, :e)
                ON CONFLICT DO NOTHING"""), {"a": row["id"], "e": evidence_id})
        return to_model(ImplementationArtifact, row)

    def artifacts_many(self, evidence_ids: list[int]) -> dict[int, list[ImplementationArtifact]]:
        if not evidence_ids:
            return {}
        rows = self._all("""
            SELECT ae.evidence_id, a.* FROM artifact_evidence ae
            JOIN implementation_artifacts a ON a.id = ae.artifact_id
            WHERE ae.evidence_id IN :ids""", ids=list(evidence_ids))
        return _by_evidence(rows, ImplementationArtifact)


def _by_evidence(rows, model) -> dict[int, list]:
    grouped: dict[int, list] = {}
    for row in rows:
        grouped.setdefault(row["evidence_id"], []).append(to_model(model, row))
    return grouped
