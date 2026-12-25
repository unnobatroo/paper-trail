"""erase what the machine made: suggestions, or the pages it read, or everything

anything a person decided, and whatever hangs off it, isn't "generated" and stays, unless
everything goes
"""

from __future__ import annotations

from typing import LiteralString

from .transaction import transaction


def _unused(evidence_id: LiteralString) -> LiteralString:
    """sql: no link and no budget points at this evidence. once the undecided ones are deleted,
    that means nobody decided on it. not exists, not "not in": one null in the subquery and not in
    matches nothing"""
    return f"""NOT EXISTS (SELECT 1 FROM links l WHERE l.evidence_id = {evidence_id})
        AND NOT EXISTS (SELECT 1 FROM budgets b WHERE b.evidence_id = {evidence_id})"""


# (table, sql), in the order they run: each step relies on the ones before it
GENERATED: list[tuple[str, LiteralString]] = [
    # budgets without evidence come from the strategy itself, they stay
    ("budgets", """
        DELETE FROM budgets b WHERE b.evidence_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM links l
            WHERE l.evidence_id = b.evidence_id AND l.review_status <> 'unreviewed')"""),
    ("links", "DELETE FROM links WHERE review_status = 'unreviewed'"),
    # contracts (artifacts) hang off evidence: unhook them from the passages about to go
    ("artifact_evidence", f"""
        DELETE FROM artifact_evidence ae WHERE {_unused("ae.evidence_id")}"""),
    ("implementation_artifacts", f"""
        UPDATE implementation_artifacts
        SET status = 'active', status_evidence_id = NULL, updated_at = now()
        WHERE status_evidence_id IS NOT NULL AND {_unused("status_evidence_id")}"""),
    # ...then take the worst status the remaining passages report, same rule as link_artifact
    ("implementation_artifacts", """
        UPDATE implementation_artifacts a
        SET status = s.status, status_evidence_id = s.evidence_id
        FROM (
            SELECT DISTINCT ON (ae.artifact_id) ae.artifact_id, e.id AS evidence_id,
                CASE e.polarity WHEN 'termination' THEN 'terminated' ELSE 'amended' END AS status
            FROM artifact_evidence ae JOIN evidence e ON e.id = ae.evidence_id
            WHERE e.polarity IN ('amendment', 'termination')
            ORDER BY ae.artifact_id, e.polarity = 'termination' DESC, e.id) s
        WHERE a.id = s.artifact_id AND a.status_evidence_id IS NULL"""),
    ("implementation_artifacts", """
        DELETE FROM implementation_artifacts a
        WHERE NOT EXISTS (SELECT 1 FROM artifact_evidence ae WHERE ae.artifact_id = a.id)"""),
    ("evidence", f"DELETE FROM evidence e WHERE {_unused('e.id')}"),
    ("candidates", """
        DELETE FROM candidates c WHERE c.review_status = 'unreviewed'
        AND NOT EXISTS (SELECT 1 FROM commitments m WHERE m.candidate_id = c.id)"""),
    # the candidates went, so the next ingest has to read those pages again
    ("document_ingest_pages", "DELETE FROM document_ingest_pages"),
    ("document_ingest_misses", "DELETE FROM document_ingest_misses"),
    ("jobs", "DELETE FROM jobs WHERE status NOT IN ('queued', 'running')"),
    # notes have no foreign key (they are about two tables): drop those whose item just went
    ("notes", """
        DELETE FROM notes n
        WHERE (n.subject_kind = 'candidate'
               AND NOT EXISTS (SELECT 1 FROM candidates c WHERE c.id = n.subject_id))
        OR (n.subject_kind = 'link'
            AND NOT EXISTS (SELECT 1 FROM links l WHERE l.id = n.subject_id))"""),
]
CACHE: list[tuple[str, LiteralString]] = [
    ("chunks", "DELETE FROM chunks"),
    # the corpus's read pages go with the cache, so its items wait to be read again
    ("corpus_items", """
        UPDATE corpus_items SET status = 'listed', page_id = NULL, attempts = 0, error = '',
            updated_at = now()
        WHERE page_id IS NOT NULL"""),
    ("pages", "DELETE FROM pages"),
]
# a table comes before the ones it points at: deleting a row doesn't delete what points at it
EVERYTHING: list[tuple[str, LiteralString]] = [(table, f"DELETE FROM {table}") for table in (
    "changes", "notes", "budgets", "links", "artifact_evidence", "implementation_artifacts",
    "source_copies", "evidence", "commitments", "candidates", "document_ingest_pages",
    "document_ingest_misses", "documents", "chunks", "corpus_items", "pages", "official_sources",
    "jobs")]


def reset(url: str, *, cache: bool, everything: bool, yes: bool) -> dict[str, int]:
    """how many rows of each table were deleted or changed. a dry run without `yes`"""
    steps = EVERYTHING if everything else GENERATED + (CACHE if cache else [])
    counts: dict[str, int] = {}
    with transaction(url, yes=yes) as conn:
        for table, sql in steps:
            counts[table] = counts.get(table, 0) + conn.execute(sql).rowcount
    return counts
