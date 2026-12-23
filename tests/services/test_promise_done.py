"""the done mark: a person's word that a whole promise is done, standing on confirmed evidence"""

from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest

from paper_trail.domain.enums import CandidateType, ChangeKind, RelationshipType, ReviewStatus
from paper_trail.domain.models import (
    EvidenceItem,
    EvidenceLink,
    OfficialSource,
    PolicyCandidate,
    SourceDocument,
)
from paper_trail.repositories.evidence import EvidenceRepository
from paper_trail.services.review_service import NothingConfirmed, ReviewService, UnknownPromise
from tests.logins import as_login

DIRECT, SUPPORTING = RelationshipType.DIRECT_IMPLEMENTATION, RelationshipType.SUPPORTING
MARKED, WITHDRAWN = ChangeKind.MARKED_DONE, ChangeKind.DONE_WITHDRAWN


@pytest.fixture
def review(policy, evidence):
    return ReviewService(policy, evidence)


@pytest.fixture
def promise(policy, review):
    """(the promise's id, its commitment's id)"""
    doc = policy.add_document(SourceDocument(title="S", publisher="P"))
    cand = policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.MEASURE, text="Fák", normalized_title="Fák",
        source_page=1, source_excerpt="500 fát ültetünk.", excerpt_on_page=True))
    return cand, review.accept_candidate(cand)


@pytest.fixture
def sibling(policy, review, promise):
    """another commitment of the same promise: the strategy repeats it, and a person named this
    one differently"""
    cand = policy.candidate(promise[0]).model_copy(update={"id": None, "source_page": 2})
    return review.accept_candidate(policy.add_candidate(cand), title="Fák máshol")


@pytest.fixture
def match(evidence, promise):
    def add(url="https://x.hu/a", commitment=promise[1]):
        ev = evidence.add_evidence(EvidenceItem(commitment_id=commitment, url=url, title=url))
        return evidence.add_link(EvidenceLink(commitment_id=commitment, evidence_id=ev, score=0.5,
                                              suggested_relationship=DIRECT))
    return add


@pytest.fixture
def marks(evidence):
    """the entries about the mark, the newest first"""
    return lambda: [(c.kind, c.reason) for c in evidence.changes() if c.kind in (MARKED, WITHDRAWN)]


def test_a_mark_needs_a_source_confirmed_as_direct(review, promise, match, marks):
    link = match()
    for decide in (lambda: None, lambda: review.accept_link(link, SUPPORTING),
                   lambda: review.reject_link(link)):
        decide()
        with pytest.raises(NothingConfirmed):
            review.set_done(promise[0], True)
    with pytest.raises(UnknownPromise):
        review.set_done(9999, True)
    assert marks() == []


def test_marking_and_taking_back_are_on_the_record_once(policy, review, promise, match, marks):
    review.accept_link(match())
    at = review.set_done(promise[0], True, "a reason belongs to a correction")
    assert at and review.set_done(promise[0], True) == at == policy.commitment(promise[1]).done_at
    for _ in range(2):
        assert review.set_done(promise[0], False, "One street of ten.") is None
    assert marks() == [(WITHDRAWN, "One street of ten."), (MARKED, None)]


@pytest.mark.parametrize("take_away", [
    lambda review, link: review.reject_link(link),
    lambda review, link: review.accept_link(link, SUPPORTING)])
def test_the_mark_goes_with_the_last_direct_source_and_does_not_come_back(
        policy, review, promise, match, marks, take_away):
    first, second = match("https://x.hu/a"), match("https://x.hu/b")
    review.accept_links([first, second])
    review.set_done(promise[0], True)
    take_away(review, first)
    assert policy.commitment(promise[1]).done_at  # the other one still backs it
    take_away(review, second)
    assert policy.commitment(promise[1]).done_at is None
    review.accept_link(second, DIRECT)
    assert policy.commitment(promise[1]).done_at is None
    assert marks() == [(WITHDRAWN, None), (MARKED, None)]


@pytest.mark.parametrize("both_before_marking", [True, False])
def test_the_mark_is_one_for_all_commitments_of_a_promise(
        policy, review, promise, sibling, match, marks, both_before_marking):
    first, second = match(), match(commitment=sibling)
    review.accept_links([first, second] if both_before_marking else [first])
    at = review.set_done(promise[0], True)
    review.accept_link(second)
    assert review.set_done(promise[0], True) == at
    review.reject_link(first)
    assert {policy.commitment(c).done_at for c in (promise[1], sibling)} == {at}
    assert marks() == [(MARKED, None)]
    review.reject_links([second])
    assert {policy.commitment(c).done_at for c in (promise[1], sibling)} == {None}
    assert marks() == [(WITHDRAWN, None), (MARKED, None)]


def test_two_last_sources_withdrawn_at_once_end_the_mark_once(
        policy, review, promise, sibling, match, marks):
    links = [match(), match(commitment=sibling)]
    for turn in range(1, 11):
        review.accept_links(links)
        review.set_done(promise[0], True)
        with ThreadPoolExecutor() as pool:
            for click in [pool.submit(review.reject_link, link) for link in links]:
                click.result()
        assert {policy.commitment(c).done_at for c in (promise[1], sibling)} == {None}
        assert [kind for kind, _ in marks()] == [WITHDRAWN, MARKED] * turn


def test_a_mark_and_a_withdrawal_at_once_never_leave_a_mark_without_a_source(
        dsn, policy, review, promise, match):
    link = match()
    for _ in range(10):
        review.accept_link(link, DIRECT)
        with ThreadPoolExecutor() as pool:
            clicks = [pool.submit(EvidenceRepository(dsn).set_done, [promise[1]], True),
                      pool.submit(EvidenceRepository(dsn).decide_link, link,
                                  ReviewStatus.REJECTED)]
            for click in clicks:
                click.result()
        assert policy.commitment(promise[1]).done_at is None


def test_the_api_login_can_set_a_mark_and_the_worker_cannot(dsn, review, promise, match):
    review.accept_link(match())
    assert EvidenceRepository(as_login(dsn, "paper_trail_api")).set_done([promise[1]], True)
    with psycopg.connect(as_login(dsn, "paper_trail_worker")) as conn, pytest.raises(
            psycopg.errors.InsufficientPrivilege):
        conn.execute("UPDATE commitments SET done_at = now()")


def test_the_citys_own_report_is_known_wherever_its_evidence_is(evidence, review, match):
    evidence.upsert_official_source(OfficialSource(url="https://x.hu/r#page=17", title="R",
                                                   progress_report=True))
    evidence.upsert_official_source(OfficialSource(url="https://x.hu/a", title="A"))
    links = [match("https://x.hu/r"), match("https://x.hu/a"), match("https://x.hu/unlisted")]
    review.accept_links(links)
    ids = [evidence.link(link).evidence_id for link in links]
    assert [evidence.evidence(i).progress_report for i in ids] == [True, False, False]
    assert [evidence.evidence_many(ids)[i].progress_report for i in ids] == [True, False, False]
    assert [c.progress_report for c in reversed(evidence.changes())] == [True, False, False]
