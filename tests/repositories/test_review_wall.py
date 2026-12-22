"""the db keeps the worker off reviewed rows, whatever the python does"""

import threading

import psycopg
import pytest

from paper_trail.domain.enums import BudgetKind, CandidateType, RelationshipType, ReviewStatus
from paper_trail.domain.models import BudgetRecord, Commitment, EvidenceItem, EvidenceLink
from paper_trail.repositories.evidence import EvidenceRepository


def _evidence(policy, evidence, url: str, status: ReviewStatus | None) -> int:
    c = policy.add_commitment(Commitment(kind=CandidateType.MEASURE, title="plant trees"))
    ev_id = evidence.add_evidence(EvidenceItem(commitment_id=c, url=url, title="t", snippet="s"))
    link_id = evidence.add_link(EvidenceLink(commitment_id=c, evidence_id=ev_id, score=0.5))
    if status:
        evidence.decide_link(link_id, status)
    return ev_id


def _worker_adds_budget(dsn: str, ev_id: int) -> None:
    # owner logs in, then drops to the worker role, same grants and triggers as prod
    with psycopg.connect(dsn) as conn:
        conn.execute("SET ROLE paper_trail_worker")
        conn.execute("INSERT INTO budgets(evidence_id, kind, amount_raw)"
                     " VALUES (%s, 'actual_expenditure', '2,5 millió Ft')", (ev_id,))


@pytest.mark.parametrize("status", [ReviewStatus.ACCEPTED, ReviewStatus.REJECTED])
def test_worker_cannot_add_money_to_reviewed_evidence(dsn, policy, evidence, status):
    ev_id = _evidence(policy, evidence, "https://jozsefvaros.hu/zarszamadas", status)
    with pytest.raises(psycopg.DatabaseError, match="reviewed evidence") as exc:
        _worker_adds_budget(dsn, ev_id)
    assert exc.value.sqlstate == "PTR01"
    assert evidence.budgets_for_evidence(ev_id) == []


def test_worker_can_add_money_to_unreviewed_evidence(dsn, policy, evidence):
    ev_id = _evidence(policy, evidence, "https://jozsefvaros.hu/koltsegvetes", None)
    _worker_adds_budget(dsn, ev_id)
    [b] = evidence.budgets_for_evidence(ev_id)
    assert b.amount_raw == "2,5 millió Ft"


def test_store_skips_money_when_a_reviewer_got_there_first(worker_dsn, policy, evidence):
    # the race: worker checked "not reviewed", then a reviewer clicked before the money landed
    ev_id = _evidence(policy, evidence, "https://jozsefvaros.hu/rendelet", ReviewStatus.ACCEPTED)
    worker = EvidenceRepository(worker_dsn)
    assert worker.add_budget(BudgetRecord(
        evidence_id=ev_id, kind=BudgetKind.ACTUAL_EXPENDITURE, amount_raw="1 millió Ft")) is None
    assert evidence.budgets_for_evidence(ev_id) == []


def test_raw_worker_insert_waits_for_a_click_in_flight(dsn, policy, evidence):
    ev_id = _evidence(policy, evidence, "https://jozsefvaros.hu/szerzodes", None)
    [link] = evidence.links()
    errors = []

    def worker():
        try:
            _worker_adds_budget(dsn, ev_id)
        except psycopg.DatabaseError as e:
            errors.append(e)

    # reviewer's transaction, held open: same lock + update decide_link does
    with psycopg.connect(dsn) as reviewer:
        reviewer.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                         (f"budget:{ev_id}",))
        reviewer.execute("UPDATE links SET review_status='accepted' WHERE id=%s", (link.id,))
        t = threading.Thread(target=worker)
        t.start()
        t.join(timeout=1)
        assert t.is_alive(), "the worker's insert should be waiting on the reviewer"
        reviewer.commit()
    t.join(timeout=10)
    assert [e.sqlstate for e in errors] == ["PTR01"]
    assert evidence.budgets_for_evidence(ev_id) == []


def test_worker_reads_the_source_registry(worker_dsn, evidence):
    """the worker's evidence search needs the registry: no RLS hiding rows from app roles"""
    from paper_trail.domain.models import OfficialSource
    evidence.upsert_official_source(OfficialSource(
        url="https://jozsefvaros.hu", publisher="Józsefváros", title="Józsefváros"))
    assert [s.url for s in EvidenceRepository(worker_dsn).official_sources()] == [
        "https://jozsefvaros.hu"]


def test_worker_notes_a_search_but_nothing_else_of_a_commitment(worker_dsn, policy):
    import psycopg
    import pytest

    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import Commitment

    cid = policy.add_commitment(Commitment(kind=CandidateType.MEASURE, title="Fák"))
    EvidenceRepository(worker_dsn).mark_searched(cid)
    assert policy.commitment(cid).searched_at is not None
    with psycopg.connect(worker_dsn) as conn, pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute("UPDATE commitments SET title = 'x' WHERE id = %s", (cid,))


def test_a_decision_keeps_its_date_until_it_is_reversed(policy, evidence):
    _evidence(policy, evidence, "https://jozsefvaros.hu/fasor", None)
    [link] = evidence.links()
    assert link.decided_at is None
    evidence.decide_link(link.id, ReviewStatus.ACCEPTED, RelationshipType.SUPPORTING)
    first = evidence.link(link.id).decided_at
    assert first is not None
    # a corrected relationship doesn't make the evidence new
    evidence.decide_link(link.id, ReviewStatus.ACCEPTED, RelationshipType.BUDGET)
    assert evidence.link(link.id).decided_at == first
    evidence.decide_link(link.id, ReviewStatus.REJECTED)
    assert evidence.link(link.id).decided_at > first


def test_worker_cannot_date_a_decision(dsn, policy, evidence):
    _evidence(policy, evidence, "https://jozsefvaros.hu/park", None)
    with psycopg.connect(dsn) as conn:
        conn.execute("SET ROLE paper_trail_worker")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            conn.execute("UPDATE links SET decided_at = now()")
