"""one commitment per title and kind

confirming every mention of a passage repeated across a strategy made one commitment per mention,
each searched on its own. this puts the copies back together without losing a decision
"""

from __future__ import annotations

import psycopg

from ...domain.enums import ChangeKind
from ...domain.models import Commitment, PolicyCandidate
from ...repositories.evidence import CLEAR_UNBACKED_DONE
from ...repositories.mapping import accepted_as, published, to_model
from ..workspace_service import commitments_of_promises, promise_key
from .transaction import transaction

# how little a decision claims: a rejection claims nothing, then the weakest relationship
_CLAIM = ["direct_implementation", "budget", "supporting", "related_but_indirect",
          "probably_unrelated"]
_DECIDED = 2  # the lowest _standing of a version a person decided on

# shown publicly with the correction a merge makes
_MERGE_REASON = ("The strategy repeats this promise, and the source had been judged twice. "
                 "The more cautious decision was kept.")

# a commitment's sources, each with its match (the link) and what a person decided on it
_SOURCES = """
    SELECT e.id, e.url, l.id AS link, l.review_status, l.relationship,
        l.suggested_relationship, l.decided_at
    FROM evidence e
    LEFT JOIN links l ON l.evidence_id = e.id AND l.commitment_id = e.commitment_id
    WHERE e.commitment_id = %s"""


def merge_duplicates(url: str, *, yes: bool) -> dict[str, int]:
    """per title and kind, keep the copy with the most review decisions; move the others' matches
    onto it, and where both have the same source keep one version of it, the one a reviewer
    decided on if either was. gives how many of each it did. a dry run without `yes`"""
    with transaction(url, yes=yes) as conn:
        # first, and in the order a reviewer's decision locks them: that one waits, or this does
        conn.execute("SELECT 1 FROM commitments ORDER BY id FOR UPDATE")
        merger = CommitmentMerger(conn)
        for copies in _duplicates(conn):
            keeper = min(copies, key=lambda c: (-c["decided"], c["id"]))["id"]
            for copy in copies:
                if copy["id"] != keeper:
                    merger.merge(keeper, copy["id"])
        _clear_unbacked_marks(conn)
    return merger.counts


def _duplicates(conn: psycopg.Connection[dict]) -> list[list[dict]]:
    """the commitments that share a title and a kind, together"""
    rows = conn.execute("""
        SELECT c.id, c.title, c.kind, (
            SELECT count(*) FROM links l
            WHERE l.commitment_id = c.id AND l.review_status <> 'unreviewed') AS decided
        FROM commitments c ORDER BY c.id""").fetchall()
    groups: dict[tuple[str, str], list[dict]] = {}
    for row in rows:
        groups.setdefault(promise_key(row["title"], row["kind"]), []).append(row)
    return [group for group in groups.values() if len(group) > 1]


def _clear_unbacked_marks(conn: psycopg.Connection[dict]) -> None:
    """the more cautious decision was kept, which can take away what a promise's done mark stood
    on. looked at once everything is merged, when each promise has the commitments it keeps"""
    commitments = [to_model(Commitment, row) for row in conn.execute("SELECT * FROM commitments")]
    mentions = [to_model(PolicyCandidate, row) for row in conn.execute("SELECT * FROM candidates")]
    promises = list(commitments_of_promises(mentions, commitments).values())
    in_one = {c for ids in promises for c in ids}
    # one whose mention is gone stands for itself
    for ids in promises + [[c.id] for c in commitments if c.id not in in_one]:
        conn.execute(CLEAR_UNBACKED_DONE.format(ids="%(ids)s"), {"ids": ids})


class CommitmentMerger:
    """puts one copy of a commitment into the one that is kept, and counts what it did"""

    def __init__(self, conn: psycopg.Connection[dict]):
        self._conn = conn
        self.counts = {"commitments merged": 0, "matches moved": 0,
                       "repeated matches dropped": 0, "decisions carried over": 0,
                       "conflicting decisions (kept the more cautious)": 0}

    def merge(self, keeper: int, copy: int) -> None:
        for source in self._conn.execute(_SOURCES, (copy,)).fetchall():
            kept = self._conn.execute(f"{_SOURCES} AND e.url = %s",
                                      (keeper, source["url"])).fetchone()
            if kept is None:
                self._move(source["id"], keeper)
                self.counts["matches moved"] += 1
            else:
                self._keep_one(source, kept, keeper)
        self._drop_commitment(keeper, copy)

    def _move(self, evidence_id: int, keeper: int) -> None:
        """a source of the copy goes to the kept commitment, with its match"""
        self._conn.execute("UPDATE evidence SET commitment_id = %s WHERE id = %s",
                           (keeper, evidence_id))
        self._conn.execute("UPDATE links SET commitment_id = %s WHERE evidence_id = %s",
                           (keeper, evidence_id))

    def _keep_one(self, source: dict, kept: dict, keeper: int) -> None:
        """both have this source, maybe with different passages: one version stands whole, so a
        decision stays with the passage it was made on"""
        ours, theirs = _standing(kept), _standing(source)
        stands, dropped = (source, kept) if theirs > ours else (kept, source)
        self._drop_repeated(dropped["id"], stands["id"])
        if stands is source:
            self._move(source["id"], keeper)
        if min(ours, theirs) >= _DECIDED and ours != theirs:
            # the same source judged twice, differently: the claim that asserts less stands
            self.counts["conflicting decisions (kept the more cautious)"] += 1
            self._record_correction(stands["id"], dropped, stands)
        elif stands is source and theirs >= _DECIDED:
            self.counts["decisions carried over"] += 1

    def _record_correction(self, evidence_id: int, dropped: dict, stands: dict) -> None:
        """readers saw both decisions, now only one: that goes on the public record too"""
        before, after = published(dropped), published(stands)
        kind = ChangeKind.between(before, after)
        if kind is None:
            return
        self._conn.execute("""
            INSERT INTO changes(commitment_id, commitment_title, evidence_id, source_title,
                source_url, kind, relationship_before, relationship_after, reason)
            SELECT c.id, c.title, e.id, e.title, e.url, %s, %s, %s, %s
            FROM evidence e JOIN commitments c ON c.id = e.commitment_id
            WHERE e.id = %s""",
            (kind.value, before and before.value, after and after.value, _MERGE_REASON,
             evidence_id))

    def _drop_repeated(self, old: int, new: int) -> None:
        """one version of a source both have goes. its contracts move to the one that stands, and
        so does its saved copy if both quote the same passage. its match, budgets and notes go
        with it"""
        self._conn.execute("""
            UPDATE implementation_artifacts SET status_evidence_id = %s
            WHERE status_evidence_id = %s""", (new, old))
        self._conn.execute("""
            UPDATE artifact_evidence ae SET evidence_id = %s
            WHERE evidence_id = %s AND NOT EXISTS (
                SELECT 1 FROM artifact_evidence k
                WHERE k.artifact_id = ae.artifact_id AND k.evidence_id = %s)""", (new, old, new))
        self._conn.execute("DELETE FROM artifact_evidence WHERE evidence_id = %s", (old,))
        self._conn.execute("""
            UPDATE source_copies SET evidence_id = %(new)s
            WHERE evidence_id = %(old)s
            AND NOT EXISTS (SELECT 1 FROM source_copies WHERE evidence_id = %(new)s)
            AND (SELECT count(DISTINCT snippet) FROM evidence
                 WHERE id IN (%(old)s, %(new)s)) = 1""", {"old": old, "new": new})
        self._conn.execute("DELETE FROM budgets WHERE evidence_id = %s", (old,))
        self._conn.execute("""
            DELETE FROM notes WHERE subject_kind = 'link'
            AND subject_id IN (SELECT id FROM links WHERE evidence_id = %s)""", (old,))
        self._conn.execute("DELETE FROM links WHERE evidence_id = %s", (old,))
        self._conn.execute("DELETE FROM evidence WHERE id = %s", (old,))
        self.counts["repeated matches dropped"] += 1

    def _drop_commitment(self, keeper: int, copy: int) -> None:
        """the copy goes, once nothing hangs off it"""
        # searched once is searched: the kept commitment takes the latest search of any copy. a
        # copy marked as done said so about the same promise
        self._conn.execute("""
            UPDATE commitments k SET searched_at = greatest(k.searched_at, c.searched_at),
                done_at = least(k.done_at, c.done_at)
            FROM commitments c WHERE c.id = %s AND k.id = %s""", (copy, keeper))
        self._leave_no_circle(keeper, copy)
        self._conn.execute("UPDATE commitments SET parent_id = %s WHERE parent_id = %s",
                           (keeper, copy))
        # its history goes on under the kept one, so the promise's page still shows it
        self._conn.execute("UPDATE changes SET commitment_id = %s WHERE commitment_id = %s",
                           (keeper, copy))
        # what readers sent about it still waits for a reviewer
        self._conn.execute("UPDATE reader_messages SET commitment_id = %s WHERE commitment_id = %s",
                           (keeper, copy))
        self._conn.execute("DELETE FROM commitments WHERE id = %s", (copy,))
        self.counts["commitments merged"] += 1

    def _leave_no_circle(self, keeper: int, copy: int) -> None:
        """what was part of the copy becomes part of the kept commitment. if that was itself under
        the copy, directly or further down, it would end up under itself: it takes the copy's
        place instead, under the copy's own parent"""
        # union, not union all: it also ends on a circle made by an earlier merge
        self._conn.execute("""
            WITH RECURSIVE above(id) AS (
                SELECT parent_id FROM commitments WHERE id = %(keeper)s
                UNION
                SELECT c.parent_id FROM commitments c JOIN above ON c.id = above.id)
            UPDATE commitments SET parent_id = (
                SELECT parent_id FROM commitments
                WHERE id = %(copy)s AND parent_id NOT IN (%(keeper)s, %(copy)s))
            WHERE id = %(keeper)s AND %(copy)s IN (SELECT id FROM above)""",
            {"keeper": keeper, "copy": copy})


def _standing(version: dict) -> int:
    """which version of a source stands, the higher: one without a match, one nobody decided on,
    then the decided ones by how little they claim"""
    if version["link"] is None:
        return 0
    if version["review_status"] == "unreviewed":
        return 1
    relationship = accepted_as(version)
    return _DECIDED + (len(_CLAIM) if relationship is None else _CLAIM.index(relationship))
