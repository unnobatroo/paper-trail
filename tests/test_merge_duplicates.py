"""one commitment per row: confirming repeats of a passage, and merging the copies made before"""

from datetime import UTC, datetime

import psycopg
import pytest

from paper_trail.domain.enums import BudgetKind, CandidateType, RelationshipType, ReviewStatus
from paper_trail.domain.models import (
    BudgetRecord,
    Commitment,
    EvidenceItem,
    EvidenceLink,
    PolicyCandidate,
    ReaderMessage,
    SourceDocument,
)
from paper_trail.maintenance import merge_duplicates
from paper_trail.repositories.reader_messages import ReaderMessageRepository
from paper_trail.services.review_service import ReviewService

TITLE = "M1.3. Klímabarát városvezetés"
ACCEPTED, REJECTED = ReviewStatus.ACCEPTED, ReviewStatus.REJECTED
DIRECT, INDIRECT = RelationshipType.DIRECT_IMPLEMENTATION, RelationshipType.INDIRECT
UNRELATED = RelationshipType.UNRELATED
CONFLICTS = "conflicting decisions (kept the more cautious)"


def _mention(policy, doc, page):
    return policy.add_candidate(PolicyCandidate(
        document_id=doc, text=TITLE, normalized_title=TITLE, source_page=page,
        suggested_type=CandidateType.OBJECTIVE, source_excerpt=TITLE, excerpt_on_page=True))


def test_confirming_a_repeated_passage_makes_one_commitment(policy, evidence):
    doc = policy.add_document(SourceDocument(title="Klímastratégia", publisher="JVÖ"))
    review = ReviewService(policy, evidence)
    first = review.accept_candidate(_mention(policy, doc, 35))
    again = _mention(policy, doc, 47)
    assert review.accept_candidate(again) == first
    assert len(policy.commitments()) == 1
    assert policy.candidate(again).review_status == ACCEPTED


def _commitment(policy, title=TITLE, parent=None):
    return policy.add_commitment(
        Commitment(kind=CandidateType.OBJECTIVE, title=title, parent_id=parent))


def _match(evidence, cid, url, status=None, relationship=None, suggested=INDIRECT):
    ev = evidence.add_evidence(EvidenceItem(commitment_id=cid, url=url, title=url))
    link = evidence.add_link(EvidenceLink(commitment_id=cid, evidence_id=ev, score=0.5,
                                          suggested_relationship=suggested))
    if status is not None:
        evidence.decide_link(link, status, relationship)
    return link


def _decisions(evidence, cid):
    return {evidence.evidence(link.evidence_id).url: (link.review_status, link.relationship)
            for link in evidence.links_for(cid)}


def test_merging_keeps_every_decision_and_one_match_per_source(policy, evidence):
    direct = RelationshipType.DIRECT_IMPLEMENTATION
    copy = _commitment(policy)
    # the copy with the most decisions is the one kept, whatever its id
    keeper = _commitment(policy, "m1.3.  klímabarát   VÁROSVEZETÉS")
    other = _commitment(policy, "Something else")
    _match(evidence, copy, "https://x.hu/a", ACCEPTED, direct)  # decided only on the copy
    _match(evidence, keeper, "https://x.hu/a")
    _match(evidence, copy, "https://x.hu/b")                   # only the copy found it
    _match(evidence, keeper, "https://x.hu/c", REJECTED)
    _match(evidence, keeper, "https://x.hu/d", ACCEPTED, direct)
    _match(evidence, copy, "https://x.hu/d", REJECTED)          # the two disagree
    _match(evidence, keeper, "https://x.hu/e", REJECTED)        # 3 decisions against 2

    dry = merge_duplicates(evidence.dsn, yes=False)
    assert dry["commitments merged"] == 1
    assert len(policy.commitments()) == 3  # a dry run changes nothing

    assert merge_duplicates(evidence.dsn, yes=True) == {
        "commitments merged": 1, "matches moved": 1, "repeated matches dropped": 2,
        "decisions carried over": 1, "conflicting decisions (kept the more cautious)": 1}
    assert {c.id for c in policy.commitments()} == {keeper, other}
    assert _decisions(evidence, keeper) == {
        "https://x.hu/a": (ACCEPTED, direct),
        "https://x.hu/b": (ReviewStatus.UNREVIEWED, None),
        "https://x.hu/c": (REJECTED, None),
        "https://x.hu/d": (REJECTED, None),  # judged twice: the rejection stands
        "https://x.hu/e": (REJECTED, None),
    }
    # a carried decision brings the day it was made
    assert all((link.decided_at is None) == (link.review_status is ReviewStatus.UNREVIEWED)
               for link in evidence.links_for(keeper))
    # the copy was searched, the kept one not: merged, it counts as searched
    # (see test_the_kept_commitment_takes_the_latest_search)
    # run again: nothing left to merge
    assert merge_duplicates(evidence.dsn, yes=True)["commitments merged"] == 0


def test_what_readers_sent_about_a_copy_is_kept(policy, evidence):
    keeper, copy = _commitment(policy), _commitment(policy)
    inbox = ReaderMessageRepository(evidence.dsn)
    inbox.add(ReaderMessage(kind="problem", note="Másik utca"), [copy], "x", datetime.now(UTC))
    merge_duplicates(evidence.dsn, yes=True)
    assert [(m.commitment_id, m.note) for m in inbox.all()] == [(keeper, "Másik utca")]


@pytest.mark.parametrize("kept, copied, stands, conflicts", [
    # (status, relationship, suggestion). an older accepted match can hold only the suggestion
    ((None, None, UNRELATED), (ACCEPTED, None, DIRECT), (ACCEPTED, DIRECT), 0),
    ((ACCEPTED, DIRECT, DIRECT), (ACCEPTED, None, UNRELATED), (ACCEPTED, UNRELATED), 1),
    ((ACCEPTED, DIRECT, UNRELATED), (ACCEPTED, None, DIRECT), (ACCEPTED, DIRECT), 0),
    ((REJECTED, None, DIRECT), (REJECTED, None, UNRELATED), (REJECTED, None), 0),
])
def test_a_match_accepted_as_suggested_counts_as_what_was_suggested(
        policy, evidence, kept, copied, stands, conflicts):
    keeper, copy = _commitment(policy), _commitment(policy)
    for i in range(2):  # more decisions: kept
        _match(evidence, keeper, f"https://x.hu/{i}", REJECTED)
    for cid, (status, relationship, suggested) in ((keeper, kept), (copy, copied)):
        link = _match(evidence, cid, "https://x.hu/a", status, relationship, suggested)
        with psycopg.connect(evidence.dsn) as conn:
            conn.execute("UPDATE links SET relationship = %s WHERE id = %s",
                         (relationship and relationship.value, link))
    assert merge_duplicates(evidence.dsn, yes=True)[CONFLICTS] == conflicts
    [link] = [l for l in evidence.links_for(keeper)
              if evidence.evidence(l.evidence_id).url == "https://x.hu/a"]
    # what the public record reads: the stored relationship, or the suggestion that was accepted
    shown = link.relationship or link.suggested_relationship
    assert (link.review_status, shown if link.review_status == ACCEPTED else None) == stands


@pytest.mark.parametrize("kept, copied, stands", [
    ("no match", ACCEPTED, "copy"),
    (None, ACCEPTED, "copy"),
    (ACCEPTED, REJECTED, "copy"),  # the more cautious
    (REJECTED, ACCEPTED, "keeper"),
    (ACCEPTED, ACCEPTED, "keeper"),
    (ACCEPTED, None, "keeper"),
    ("no match", None, "copy"),
    (None, None, "keeper"),
])
def test_a_source_both_have_is_kept_whole_as_the_version_that_stands(
        policy, evidence, kept, copied, stands):
    keeper, copy = _commitment(policy), _commitment(policy)
    for i in range(2):  # more decisions: kept
        _match(evidence, keeper, f"https://x.hu/{i}", REJECTED)
    versions = {}
    for name, cid, status in (("keeper", keeper, kept), ("copy", copy, copied)):
        # each quotes a passage of its own from the same page, with its own money and note
        ev = evidence.add_evidence(EvidenceItem(commitment_id=cid, url="https://x.hu/a",
                                                title="A", snippet=f"passage of the {name}"))
        evidence.add_budget(BudgetRecord(evidence_id=ev, kind=BudgetKind.ESTIMATED_COST,
                                         amount_raw=name))
        link = None
        if status != "no match":
            link = evidence.add_link(EvidenceLink(commitment_id=cid, evidence_id=ev, score=0.5))
            if status is not None:
                evidence.decide_link(link, status, DIRECT if status == ACCEPTED else None)
            with psycopg.connect(evidence.dsn) as conn:
                conn.execute("INSERT INTO notes(subject_kind, subject_id, title_en, summary_en, "
                             "suggestion, author) VALUES ('link', %s, 'A', 'A', 'accept', 'T')",
                             (link,))
        versions[name] = (ev, link, status)

    merge_duplicates(evidence.dsn, yes=True)

    ev, link, status = versions.pop(stands)
    [(dropped, dropped_link, _)] = versions.values()
    assert evidence.evidence(ev).commitment_id == keeper
    assert evidence.evidence(ev).snippet == f"passage of the {stands}"
    assert [b.amount_raw for b in evidence.budgets_for_evidence(ev)] == [stands]
    assert [(l.id, l.review_status) for l in evidence.links_for(keeper) if l.evidence_id == ev] == [
        (link, status or ReviewStatus.UNREVIEWED)]
    assert evidence.evidence(dropped) is None
    assert set(policy.notes("link", [link, dropped_link or 0])) == {link}


def test_the_kept_commitment_takes_the_latest_search(policy, evidence):
    keeper, copy = _commitment(policy), _commitment(policy)
    _match(evidence, keeper, "https://x.hu/a", ACCEPTED)  # more decisions: kept
    evidence.mark_searched(copy)
    merge_duplicates(evidence.dsn, yes=True)
    assert [c.id for c in policy.commitments()] == [keeper]
    assert policy.commitment(keeper).searched_at is not None


@pytest.mark.parametrize("kept_as, still_done", [(None, True), (INDIRECT, False)])
def test_a_done_mark_moves_along_and_goes_when_its_source_is_corrected(
        policy, evidence, kept_as, still_done):
    keeper, copy = _commitment(policy), _commitment(policy)
    _match(evidence, keeper, "u1", ACCEPTED, INDIRECT)
    if kept_as:  # the same source, judged more cautiously
        _match(evidence, keeper, "u2", ACCEPTED, kept_as)
    _match(evidence, copy, "u2", ACCEPTED, DIRECT)
    marked = evidence.set_done([copy], True)
    merge_duplicates(evidence.dsn, yes=True)
    assert policy.commitment(keeper).done_at == (marked if still_done else None)
    assert [c.kind for c in evidence.changes([keeper])].count("done_withdrawn") == (not still_done)


@pytest.mark.parametrize("sibling_backs_it", [True, False])
def test_merging_ends_a_mark_only_when_the_whole_promise_has_nothing_left(
        policy, evidence, sibling_backs_it):
    doc = policy.add_document(SourceDocument(title="Klímastratégia", publisher="JVÖ"))
    keeper, copy, sibling = [policy.add_commitment(Commitment(
        kind=CandidateType.OBJECTIVE, title=title, candidate_id=_mention(policy, doc, page)))
        for page, title in enumerate([TITLE, TITLE, "Named differently"], 1)]
    _match(evidence, keeper, "u1", REJECTED)
    _match(evidence, keeper, "u2", ACCEPTED, INDIRECT)
    _match(evidence, copy, "u2", ACCEPTED, DIRECT)  # judged twice: the cautious one is kept
    _match(evidence, sibling, "u3", ACCEPTED, DIRECT if sibling_backs_it else INDIRECT)
    marked = evidence.set_done([keeper, copy, sibling], True)
    merge_duplicates(evidence.dsn, yes=True)
    assert {c.id: c.done_at for c in policy.commitments()} == dict.fromkeys(
        [keeper, sibling], marked if sibling_backs_it else None)
    kinds = [c.kind for c in evidence.changes()]
    assert (kinds.count("marked_done"), kinds.count("done_withdrawn")) == (1, not sibling_backs_it)


def _parents(policy):
    return {c.id: c.parent_id for c in policy.commitments()}


def test_a_commitment_kept_from_under_its_own_copy_takes_the_copys_place(policy, evidence):
    top = _commitment(policy, "Top")
    copy = _commitment(policy, parent=top)
    keeper = _commitment(policy, parent=copy)
    child = _commitment(policy, "Child", parent=copy)
    _match(evidence, keeper, "https://x.hu/a", ACCEPTED)  # more decisions: kept
    merge_duplicates(evidence.dsn, yes=True)
    # what was part of the copy is part of the kept one, which isn't part of itself
    assert _parents(policy) == {top: None, keeper: top, child: keeper}


def test_merging_makes_no_circle_through_another_commitment(policy, evidence):
    copy = _commitment(policy)
    between = _commitment(policy, "Between", parent=copy)
    keeper = _commitment(policy, parent=between)
    _match(evidence, keeper, "https://x.hu/a", ACCEPTED)
    merge_duplicates(evidence.dsn, yes=True)
    assert _parents(policy) == {keeper: None, between: keeper}
