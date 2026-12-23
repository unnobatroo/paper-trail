"""the public record: which decisions leave a trace on it, and which don't"""

import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest

from paper_trail.domain.enums import CandidateType, ChangeKind, RelationshipType, ReviewStatus
from paper_trail.domain.models import (
    Commitment,
    EvidenceItem,
    EvidenceLink,
    PolicyCandidate,
    SourceDocument,
)
from paper_trail.maintenance import merge_duplicates
from paper_trail.repositories.evidence import EvidenceRepository
from paper_trail.services.changes_service import ChangesService
from paper_trail.services.review_service import ReviewService
from tests.logins import as_login

DIRECT, SUPPORTING = RelationshipType.DIRECT_IMPLEMENTATION, RelationshipType.SUPPORTING
UNRELATED = RelationshipType.UNRELATED
ADDED, WITHDRAWN = ChangeKind.EVIDENCE_ADDED, ChangeKind.EVIDENCE_WITHDRAWN
RELABELLED = ChangeKind.RELATIONSHIP_CHANGED
SQL = Path(__file__).parents[2] / "db" / "sql" / "027_changes.sql"


@pytest.fixture
def review(policy, evidence):
    return ReviewService(policy, evidence)


@pytest.fixture
def history(policy, evidence):
    return ChangesService(policy, evidence)


def _promise(policy, title="Fák ültetése", page=1):
    """(the row's id, its commitment's id)"""
    doc = policy.add_document(SourceDocument(title="S", publisher="P"))
    cand = policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.MEASURE, text=title, normalized_title=title,
        source_page=page, source_excerpt=f"{title}: 500 fa, {page}.", excerpt_on_page=True))
    return cand, policy.add_commitment(Commitment(
        candidate_id=cand, kind=CandidateType.MEASURE, title=title))


def _match(evidence, commitment, url="https://x.hu/a", suggested=DIRECT):
    ev = evidence.add_evidence(EvidenceItem(commitment_id=commitment, url=url, title=f"Page {url}"))
    return evidence.add_link(EvidenceLink(commitment_id=commitment, evidence_id=ev, score=0.5,
                                          suggested_relationship=suggested))


def _said(changes):
    return [(c.kind, c.relationship_before, c.relationship_after, c.reason) for c in changes]


def test_a_source_leaves_its_whole_story(policy, evidence, review, history):
    promise, com = _promise(policy)
    link = _match(evidence, com)
    review.accept_link(link)
    review.accept_link(link, SUPPORTING, "It only mentions the work.")
    review.reject_link(link, "It is about another district.")
    changes = history.latest()
    assert _said(changes) == [
        (WITHDRAWN, SUPPORTING, None, "It is about another district."),
        (RELABELLED, DIRECT, SUPPORTING, "It only mentions the work."),
        (ADDED, None, DIRECT, None)]
    assert [c.correction for c in changes] == [True, True, False]
    assert {(c.promise_id, c.promise_title, c.source_url) for c in changes} == {
        (promise, "Fák ültetése", "https://x.hu/a")}


def test_what_readers_never_saw_or_already_see_leaves_no_trace(policy, evidence, review, history):
    _, com = _promise(policy)
    never_published = _match(evidence, com, "https://x.hu/a")
    review.reject_link(never_published, "Not about this.")
    review.reject_link(never_published)
    evidence.decide_link(9999, ReviewStatus.ACCEPTED)
    assert history.latest() == []
    link = _match(evidence, com, "https://x.hu/b")
    review.accept_link(link, SUPPORTING, "a reason belongs to a correction")
    review.accept_link(link, SUPPORTING)
    # accepted again without naming a relationship: the one a person chose stays
    review.accept_link(link)
    assert _said(history.latest()) == [(ADDED, None, SUPPORTING, None)]


def test_a_source_confirmed_as_unrelated_is_never_on_the_record(policy, evidence, review, history):
    _, com = _promise(policy)
    link = _match(evidence, com, suggested=UNRELATED)
    review.accept_link(link)  # as suggested
    review.reject_link(link)
    review.accept_link(link, UNRELATED)
    assert history.latest() == []
    review.accept_link(link, DIRECT)
    review.accept_link(link, UNRELATED, "It is about another street.")
    review.reject_link(link)
    assert _said(history.latest()) == [
        (WITHDRAWN, DIRECT, None, "It is about another street."), (ADDED, None, DIRECT, None)]


def test_bulk_decisions_are_recorded_the_same_way(policy, evidence, review, history):
    _, com = _promise(policy)
    links = [_match(evidence, com, f"https://x.hu/{i}") for i in range(3)]
    review.accept_links(links[:2], {links[1]: SUPPORTING})
    review.reject_links(links[1:])
    assert _said(history.latest()) == [
        (WITHDRAWN, SUPPORTING, None, None), (ADDED, None, SUPPORTING, None),
        (ADDED, None, DIRECT, None)]


def test_two_decisions_at_once_are_recorded_once(dsn, policy, evidence, history):
    _, com = _promise(policy)
    link = _match(evidence, com)
    clicks = [threading.Thread(target=EvidenceRepository(dsn).decide_link,
                               args=(link, ReviewStatus.ACCEPTED, DIRECT)) for _ in range(4)]
    for click in clicks:
        click.start()
    for click in clicks:
        click.join()
    assert _said(history.latest()) == [(ADDED, None, DIRECT, None)]


def test_accepting_keeps_a_relationship_chosen_just_before_it(
        dsn, policy, evidence, review, history):
    _, com = _promise(policy)
    link = _match(evidence, com)
    review.accept_link(link)
    # another reviewer's correction, not saved yet when the click comes
    with ThreadPoolExecutor() as reviewer, psycopg.connect(dsn) as other:
        other.execute("UPDATE links SET relationship = %s WHERE id = %s", (SUPPORTING.value, link))
        click = reviewer.submit(review.accept_link, link)
        with pytest.raises(TimeoutError):  # it waits for the correction
            click.result(timeout=1)
        other.commit()
        click.result(timeout=10)
    assert evidence.link(link).relationship == SUPPORTING


def test_a_decision_that_cannot_be_recorded_is_not_saved(dsn, policy, evidence):
    _, com = _promise(policy)
    link = _match(evidence, com)
    with psycopg.connect(dsn) as conn:
        conn.execute("ALTER TABLE changes ADD CHECK (kind = 'evidence_withdrawn')")
    with pytest.raises(Exception, match="changes"):
        evidence.decide_link(link, ReviewStatus.ACCEPTED, DIRECT)
    assert evidence.link(link).review_status == ReviewStatus.UNREVIEWED


def test_the_history_survives_the_promise_and_the_source(dsn, policy, evidence, review, history):
    _, com = _promise(policy, "**Fák ültetése**")
    review.accept_link(_match(evidence, com))
    with psycopg.connect(dsn) as conn:
        for table in ("links", "evidence", "commitments", "candidates"):
            conn.execute(f"DELETE FROM {table}")
    [change] = history.latest()
    assert change.promise_id is None
    assert (change.promise_title, change.source_title) == ("Fák ültetése", "Page https://x.hu/a")


def test_a_promises_history_covers_every_commitment_in_its_row(policy, evidence, review, history):
    promise, first = _promise(policy, page=1)
    _, second = _promise(policy, page=2)  # the same title and kind: the same row
    _, other = _promise(policy, "Napelemek", page=3)
    for i, com in enumerate((first, second, other)):
        review.accept_link(_match(evidence, com, f"https://x.hu/{i}"))
    assert [c.source_url for c in history.of_promise(promise)] == ["https://x.hu/1",
                                                                   "https://x.hu/0"]
    assert len(history.of_promise(promise, limit=1)) == 1
    assert history.of_promise(9999) is None


def test_merging_copies_keeps_their_history_and_records_what_it_corrects(
        dsn, policy, evidence, review, history):
    promise, keeper = _promise(policy, page=1)
    _, copy = _promise(policy, page=2)
    review.accept_link(_match(evidence, keeper), SUPPORTING)
    review.accept_link(_match(evidence, copy), DIRECT)
    merge_duplicates(dsn, yes=True)
    correction, *rest = history.of_promise(promise)
    assert (correction.kind, correction.relationship_before, correction.relationship_after) == (
        RELABELLED, DIRECT, SUPPORTING)
    assert "judged twice" in correction.reason
    assert _said(rest) == [(ADDED, None, DIRECT, None), (ADDED, None, SUPPORTING, None)]


@pytest.mark.parametrize("kept, copied", [(UNRELATED, DIRECT), (DIRECT, UNRELATED)])
def test_merging_withdraws_a_source_one_copy_called_unrelated(
        dsn, policy, evidence, review, history, kept, copied):
    promise, keeper = _promise(policy, page=1)
    _, copy = _promise(policy, page=2)
    review.accept_link(_match(evidence, keeper), kept)
    review.accept_link(_match(evidence, copy), copied)
    merge_duplicates(dsn, yes=True)
    correction, *rest = history.of_promise(promise)
    assert (correction.kind, correction.relationship_before, correction.relationship_after) == (
        WITHDRAWN, DIRECT, None)
    assert "judged twice" in correction.reason
    assert _said(rest) == [(ADDED, None, DIRECT, None)]


def test_merging_an_unrelated_source_with_a_rejected_one_corrects_nothing(
        dsn, policy, evidence, review, history):
    _, keeper = _promise(policy, page=1)
    _, copy = _promise(policy, page=2)
    review.accept_link(_match(evidence, keeper), UNRELATED)
    review.reject_link(_match(evidence, copy))
    assert merge_duplicates(dsn, yes=True)["conflicting decisions (kept the more cautious)"] == 1
    assert history.latest() == []


def test_older_confirmations_are_carried_over_only_with_their_real_date(
        dsn, policy, evidence, review, history):
    _, com = _promise(policy)
    dated, undated, rejected, unrelated, suggested = (
        _match(evidence, com, f"https://x.hu/{i}") for i in range(5))
    review.accept_links([dated, undated, unrelated, suggested], {unrelated: UNRELATED})
    review.reject_link(rejected)
    with psycopg.connect(dsn) as conn:
        conn.execute("DROP TABLE changes")
        conn.execute("UPDATE links SET decided_at = '2026-12-01T10:00Z' WHERE id = %s", (dated,))
        conn.execute("UPDATE links SET decided_at = NULL WHERE id = %s", (undated,))
        # an older row can hold the relationship only as the suggestion that was accepted
        conn.execute("UPDATE links SET relationship = NULL, suggested_relationship = %s "
                     "WHERE id = %s", (UNRELATED.value, suggested))
        conn.execute(SQL.read_text())
    [change] = history.latest()
    assert (change.source_url, change.kind) == ("https://x.hu/0", ADDED)
    assert change.happened_at.isoformat().startswith("2026-12-01")
    assert change.relationship_after is None  # what it was confirmed as then isn't known


@pytest.mark.parametrize("role, may", [("paper_trail_api", {"SELECT", "INSERT"}),
                                       ("paper_trail_worker", {"SELECT"})])
def test_nobody_but_the_owner_can_rewrite_the_history(dsn, role, may):
    with psycopg.connect(dsn) as conn:
        granted = {p for p in ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE")
                   if conn.execute("SELECT has_table_privilege(%s, 'changes', %s)",
                                   (role, p)).fetchone()[0]}
    assert granted == may


def test_the_api_login_can_record_a_change(dsn, policy, evidence, history):
    _, com = _promise(policy)
    link = _match(evidence, com)
    api = EvidenceRepository(as_login(dsn, "paper_trail_api"))
    api.decide_link(link, ReviewStatus.ACCEPTED, DIRECT)
    assert len(history.latest()) == 1


def test_a_promise_keeps_its_address_when_a_mention_of_it_is_decided(policy, evidence):
    doc = policy.add_document(SourceDocument(title="S", publisher="P"))
    first, second = (policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.MEASURE, text="Fák", normalized_title="Fák",
        source_page=4, source_excerpt=quote)) for quote in ("500 fa.", "600 fa."))
    # a changed row moves to the end of the table, and the two are on the same page
    policy.set_candidate_status(first, ReviewStatus.ACCEPTED)
    assert [c.id for c in policy.candidates()] == [first, second]
