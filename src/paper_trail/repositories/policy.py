"""what the strategies promise: documents, the candidates read from them, and the commitments a
person confirmed. also which pages were read already, the notes and the language profiles
"""

from __future__ import annotations

import json

from sqlalchemy import text
from sqlalchemy.engine import Connection

from ..domain.enums import CandidateType, ReviewStatus
from ..domain.models import Commitment, Note, PolicyCandidate, SourceDocument
from .database import Repo, as_json
from .mapping import to_model


class PolicyRepository(Repo):
    # documents

    def add_document(self, doc: SourceDocument) -> int:
        """its id; the same document added twice stays one"""
        values = {"title": doc.title, "publisher": doc.publisher, "url": doc.url}
        with self._engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO documents(title, publisher, url)
                VALUES (:title, :publisher, :url)
                ON CONFLICT(title, publisher, url) DO NOTHING"""), values)
            return conn.execute(text("""
                SELECT id FROM documents
                WHERE title=:title AND publisher=:publisher AND url=:url"""), values).scalar_one()

    def documents(self) -> list[SourceDocument]:
        rows = self._all("SELECT * FROM documents ORDER BY id")
        return [to_model(SourceDocument, row) for row in rows]

    def document(self, document_id: int) -> SourceDocument | None:
        row = self._one("SELECT * FROM documents WHERE id=:id", id=document_id)
        return to_model(SourceDocument, row) if row else None

    # which pages were read. `extractor` names the model and its settings, `content_sha` the
    # exact pdf file, so a new model or a revised pdf is read afresh

    def ingested_pages(self, document_id: int, extractor: str,
                       content_sha: str | None = None) -> set[int]:
        """the pages already read. with a content_sha, only those read from that same file (or
        read before we kept track of the file, stored as '')"""
        if content_sha is None:
            rows = self._all("""
                SELECT page_number FROM document_ingest_pages
                WHERE document_id=:d AND extractor=:x""", d=document_id, x=extractor)
        else:
            rows = self._all("""
                SELECT page_number FROM document_ingest_pages
                WHERE document_id=:d AND extractor=:x AND content_sha IN (:c, '')""",
                             d=document_id, x=extractor, c=content_sha)
        return {row["page_number"] for row in rows}

    def page_misses(self, document_id: int, extractor: str, content_sha: str) -> dict[int, int]:
        """page number -> how many times in a row the model gave no usable answer for it"""
        rows = self._all("""
            SELECT page_number, misses FROM document_ingest_misses
            WHERE document_id=:d AND extractor=:x AND content_sha=:c""",
                         d=document_id, x=extractor, c=content_sha)
        return {row["page_number"]: row["misses"] for row in rows}

    def add_page_misses(self, document_id: int, extractor: str, content_sha: str,
                        pages: list[int]) -> None:
        if not pages:
            return
        with self._engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO document_ingest_misses(document_id, extractor, content_sha, page_number)
                VALUES (:d, :x, :c, :p)
                ON CONFLICT (document_id, extractor, content_sha, page_number)
                DO UPDATE SET misses = document_ingest_misses.misses + 1"""),
                [{"d": document_id, "x": extractor, "c": content_sha, "p": p} for p in pages])

    def add_page_candidates(self, document_id: int, extractor: str, content_sha: str,
                            pages: list[int], cands: list[PolicyCandidate]) -> int:
        """save the candidates of some pages and mark those pages as read, all or nothing. after
        a crash, a retry reads exactly the pages that weren't saved. gives how many candidates
        are new"""
        with self._engine.begin() as conn:
            added = sum(self._save_candidate(conn, cand)[1] for cand in cands)
            conn.execute(text("""
                INSERT INTO document_ingest_pages(document_id, extractor, content_sha, page_number)
                VALUES (:d, :x, :c, :p) ON CONFLICT DO NOTHING"""),
                [{"d": document_id, "x": extractor, "c": content_sha, "p": p} for p in pages])
            # the pages could be read after all, so their misses start again from zero. a miss is
            # stored under the extractor's name plus its settings: "name/settings"
            conn.execute(text("""
                DELETE FROM document_ingest_misses
                WHERE document_id=:d AND content_sha=:c AND page_number = ANY(:p)
                AND (extractor = :x OR left(extractor, length(:x) + 1) = :x || '/')"""),
                {"d": document_id, "c": content_sha, "p": pages, "x": extractor})
        return added

    # candidates: what the model found, waiting for a person

    def add_candidate(self, cand: PolicyCandidate) -> int:
        with self._engine.begin() as conn:
            return self._save_candidate(conn, cand)[0]

    def _save_candidate(self, conn: Connection, cand: PolicyCandidate) -> tuple[int, bool]:
        """(its id, whether it's new). the same quote on the same page is the same candidate,
        whatever else the model says about it, so reading a strategy again keeps every decision.
        spaces in the quote don't count"""
        quote = "".join(cand.source_excerpt.split())
        self._lock(conn, f"candidate:{cand.document_id}:{cand.source_page}:{quote}")
        found = conn.execute(text("""
            SELECT id FROM candidates
            WHERE document_id=:d AND source_page=:p
            AND md5(regexp_replace(source_excerpt, '\\s', '', 'g'))
                = md5(regexp_replace(:e, '\\s', '', 'g'))"""),
            {"d": cand.document_id, "p": cand.source_page, "e": cand.source_excerpt}).scalar()
        if found:
            return found, False
        values = cand.model_dump(include={
            "document_id", "text", "normalized_title", "source_page", "source_excerpt", "code",
            "excerpt_on_page", "responsible_org", "timeframe", "deadline_year", "unit",
            "target_value"})
        values["suggested_type"] = cand.suggested_type.value
        new_id = conn.execute(text("""
            INSERT INTO candidates(document_id, suggested_type, text, normalized_title,
                source_page, source_excerpt, code, excerpt_on_page, responsible_org,
                timeframe, deadline_year, unit, target_value)
            VALUES (:document_id, :suggested_type, :text, :normalized_title,
                :source_page, :source_excerpt, :code, :excerpt_on_page, :responsible_org,
                :timeframe, :deadline_year, :unit, :target_value)
            RETURNING id"""), values).scalar_one()
        return new_id, True

    def candidates(self, status: ReviewStatus | None = None) -> list[PolicyCandidate]:
        where = " WHERE review_status=:s" if status else ""
        rows = self._all(f"SELECT * FROM candidates{where} ORDER BY source_page, id",
                         s=status and status.value)
        return [to_model(PolicyCandidate, row) for row in rows]

    def candidate(self, candidate_id: int) -> PolicyCandidate | None:
        row = self._one("SELECT * FROM candidates WHERE id=:id", id=candidate_id)
        return to_model(PolicyCandidate, row) if row else None

    def may_change_candidates(self) -> bool:
        """whether this login may confirm promises. the public site's may only decide on sources"""
        row = self._one("SELECT has_table_privilege('candidates', 'UPDATE') AS may")
        return bool(row and row["may"])

    def set_candidate_status(self, candidate_id: int, status: ReviewStatus) -> None:
        self._exec("UPDATE candidates SET review_status=:s WHERE id=:id",
                   s=status.value, id=candidate_id)

    # commitments: the candidates a person confirmed

    def add_commitment(self, com: Commitment) -> int:
        """its id. accepting the same candidate twice gives one commitment"""
        with self._engine.begin() as conn:
            self._lock(conn, f"commitment:{com.candidate_id}")
            if com.candidate_id is not None:
                found = conn.execute(text("SELECT id FROM commitments WHERE candidate_id=:c"),
                                     {"c": com.candidate_id}).scalar()
                if found:
                    return found
            values = com.model_dump(include={
                "candidate_id", "parent_id", "title", "summary", "code", "responsible_org",
                "timeframe", "deadline_year", "unit", "target_value", "source_page"})
            values["kind"] = com.kind.value
            values["jurisdiction"] = com.asset_owner_jurisdiction
            return conn.execute(text("""
                INSERT INTO commitments(candidate_id, parent_id, kind, title, summary, code,
                    responsible_org, timeframe, deadline_year, unit, target_value, source_page,
                    asset_owner_jurisdiction)
                VALUES (:candidate_id, :parent_id, :kind, :title, :summary, :code,
                    :responsible_org, :timeframe, :deadline_year, :unit, :target_value,
                    :source_page, :jurisdiction)
                RETURNING id"""), values).scalar_one()

    def commitments(self, kind: CandidateType | None = None) -> list[Commitment]:
        where = " WHERE kind=:k" if kind else ""
        rows = self._all(f"SELECT * FROM commitments{where} ORDER BY code, id",
                         k=kind and kind.value)
        return [to_model(Commitment, row) for row in rows]

    def commitment(self, commitment_id: int) -> Commitment | None:
        row = self._one("SELECT * FROM commitments WHERE id=:id", id=commitment_id)
        return to_model(Commitment, row) if row else None

    def set_commitment_jurisdiction(self, commitment_id: int, jurisdiction: str) -> None:
        """another owner has other sites, which nobody has searched for this commitment yet"""
        self._exec("""
            UPDATE commitments SET asset_owner_jurisdiction=:j, searched_at=NULL
            WHERE id=:id AND asset_owner_jurisdiction IS DISTINCT FROM :j""",
                   j=jurisdiction, id=commitment_id)

    # notes: a model's plain-english explanation of a candidate or a match

    def notes(self, kind: str, ids: list[int]) -> dict[int, Note]:
        if not ids:
            return {}
        rows = self._all("SELECT * FROM notes WHERE subject_kind=:k AND subject_id IN :ids",
                         k=kind, ids=ids)
        return {row["subject_id"]: Note.model_validate(dict(row)) for row in rows}

    def put_note(self, note: Note) -> None:
        self._exec("""
            INSERT INTO notes(subject_kind, subject_id, title_en, summary_en, suggestion,
                reason_en, author, updated_at)
            VALUES (:subject_kind, :subject_id, :title_en, :summary_en, :suggestion,
                :reason_en, :author, CURRENT_TIMESTAMP)
            ON CONFLICT(subject_kind, subject_id) DO UPDATE SET
                title_en=excluded.title_en, summary_en=excluded.summary_en,
                suggestion=excluded.suggestion, reason_en=excluded.reason_en,
                author=excluded.author, updated_at=excluded.updated_at""", **note.model_dump())

    # language profiles: the words and patterns our rules look for in one language

    def language_profile(self, code: str) -> dict | None:
        row = self._one("SELECT profile FROM language_profiles WHERE code=:c", c=code)
        return json.loads(row["profile"]) if row else None

    def put_language_profile(self, code: str, profile: dict) -> None:
        self._exec("""
            INSERT INTO language_profiles(code, profile, updated_at)
            VALUES (:c, :p, CURRENT_TIMESTAMP)
            ON CONFLICT(code) DO UPDATE
            SET profile=excluded.profile, updated_at=excluded.updated_at""",
                   c=code, p=as_json(profile))
