"""The review workspace's rows: what needs doing for each commitment, and in which stage.

Plain functions with no web framework in them, so the API and the tests share one set of rules.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date, datetime

from ..domain.enums import CandidateType, RelationshipType, ReviewStatus
from ..domain.models import Commitment, PolicyCandidate, saved_id
from ..ml.judge import worth_searching
from ..ml.lang import LanguageProfile
from ..repositories.policy import PolicyRepository

STAGES = ("confirm", "search", "review", "done", "rejected")
KIND_ORDER = ["objective", "target", "measure", "indicator", "background", "unclear"]
SEARCHABLE = {CandidateType.OBJECTIVE, CandidateType.MEASURE, CandidateType.TARGET}


def display_title(title: str | None) -> str:
    """Return a title without the Markdown characters and edge punctuation the model leaves in."""
    text = re.sub(r"\s+", " ", re.sub(r"[*_#`>]+", "", title or "")).strip()
    return re.sub(r"^[.:–—\-\s]+|[.:–—\-\s]+$", "", text)


def promise_key(title: str | None, kind: str) -> tuple[str, str]:
    """Return what makes two mentions, or two commitments, one promise: the title as shown, in
    any case and spacing, and the kind."""
    return display_title(title).lower(), kind


# a plan code in front of a title: "M1.1.1", "A1.2.2.", "Sz1.3"
_PLAN_CODE = re.compile(r"^\s*(?:[^\W\d_]{1,3}\d+(?:\.\d+)*|\d+(?:\.\d+)+)\.?\s+")
_WORD = re.compile(r"[^\W\d_]{2,}")
# a heading's quote is its title with at most a short label in front ("Stratégiai cél:")
_HEADING_LABEL_WORDS = 3


def strip_plan_code(title: str) -> str:
    """Return a title without the plan code in front of it ("M1.1.1 Fák" -> "Fák")."""
    return _PLAN_CODE.sub("", display_title(title))


def is_heading(cand: PolicyCandidate) -> bool:
    """Tell whether a mention is only a heading: its quote is the title it was named after, with
    at most a plan code and a short label in front ("Stratégiai cél: Klímabarát város") and
    nothing after it. Anything after the title (a number, a sentence) makes it a commitment."""
    title = strip_plan_code(cand.normalized_title)
    quote = _PLAN_CODE.sub("", " ".join((cand.source_excerpt or "").split()))
    at = quote.lower().find(title.lower()) if title else -1
    if at < 0:
        return False
    before, after = quote[:at], quote[at + len(title):]
    if _WORD.search(after) or any(ch.isdigit() for ch in after + before):
        return False
    return len(_WORD.findall(before)) <= _HEADING_LABEL_WORDS


@dataclass
class Row:
    """One commitment across the pipeline: its source mentions, review and evidence."""

    id: int
    title: str
    kind: str
    group: list[PolicyCandidate]
    commitments: list[Commitment] = field(default_factory=list)
    trail: list = field(default_factory=list)  # TrailRow
    pending: list = field(default_factory=list)  # LinkView, unreviewed with evidence
    evidence: int = 0
    searchable: bool = False
    stage: str = "confirm"
    # only a heading, still waiting to be confirmed; a heading someone confirmed is a commitment
    heading: bool = False
    # when a person marked it as done as a whole; None = nobody has
    done_at: datetime | None = None
    # a contract behind its direct evidence was later amended or cancelled: a done mark stays a
    # person's word, but is never shown without this
    contract_changed: bool = False
    # what the record says, for the overview (see _verdict); None when it isn't tracked
    verdict: str | None = None
    # every commitment of it searched (or with nothing to search): the search coverage
    searched: bool = False
    # the last year it was promised by, and where that stands (see _deadline)
    deadline_year: int | None = None
    deadline: str | None = None
    # the profile's topic its title names; None when it names none
    topic: str | None = None


def _stage(r: Row) -> str:
    if any(c.review_status == ReviewStatus.UNREVIEWED for c in r.group):
        return "confirm"
    if not r.commitments:
        return "rejected"
    if r.pending:
        return "review"
    # searched with nothing left to review is done, found or not ("Nothing found"); every
    # commitment of the row has to be, so one whose search failed still waits in To search,
    # whatever its siblings found
    if not r.searchable or _covered(r):
        return "done"
    return "search"


def _covered(r: Row) -> bool:
    """every commitment of the row searched, or with nothing to search (one Jev reads as a goal
    or a heading is never searched)"""
    return bool(r.commitments) and all(c.searched_at or not worth_searching(c.checkable)
                                       for c in r.commitments)


# what a person must have confirmed a source as for it to show the work moving. a supporting or
# indirect one, a plan among them, shows no progress
_SHOWS_WORK = {RelationshipType.DIRECT_IMPLEMENTATION, RelationshipType.BUDGET}


def _verdict(r: Row) -> str | None:
    """what the record says about a tracked commitment. only evidence a person accepted counts:
    a suggested match is open work, never progress. "done" is a person's word about the whole
    promise, never a word in a source, and "reported" is progress that only the municipality's own
    progress reports show. None when it isn't tracked: still to confirm, rejected, or with nothing
    to look for (an indicator, a goal the judge read as one)"""
    if r.stage in ("confirm", "rejected"):
        return None
    if r.done_at:
        return "done"
    shown = [e for t in r.trail for e, relationship in zip(t.evidence, t.relationships, strict=True)
             if relationship in _SHOWS_WORK]
    if shown:
        return "reported" if all(e.progress_report for e in shown) else "progress"
    if r.stage == "review":
        return "review"
    if r.stage == "search":
        return "unsearched"  # not searched yet, or a search that hasn't finished for all of it
    return "gap" if r.searchable else None


# a promise due this year or next is due soon: strategies name a year, never a day
_SOON_YEARS = 1


def _deadline_year(r: Row, profile: LanguageProfile) -> int | None:
    """the last year its commitments name, else the last one in the quotes a person confirmed
    (a repeated passage joins a commitment that keeps only its first quote)"""
    named = [c.deadline_year for c in r.commitments if c.deadline_year]
    quoted = [profile.deadline_year(c.source_excerpt) for c in r.group
              if r.commitments and c.review_status == ReviewStatus.ACCEPTED]
    return max(named or [y for y in quoted if y], default=None)


def _deadline(r: Row, this_year: int) -> str | None:
    """where a tracked commitment stands against its year. "passed" says only that the year is
    over and nobody marked the promise as done, not that it wasn't done. None without a year, and
    once it is done"""
    if r.deadline_year is None or r.verdict in (None, "done"):
        return None
    if r.deadline_year < this_year:
        return "passed"
    return "soon" if r.deadline_year <= this_year + _SOON_YEARS else "later"


def build_rows(cands: Sequence[PolicyCandidate], commitments: list[Commitment],
               links: list, trail: list, profile: LanguageProfile | None = None,
               this_year: int | None = None) -> list[Row]:
    """Group candidates, commitments, links and trail rows into one Row per commitment.

    Candidates with the same title and kind share a row, and each row keeps every source mention.
    `profile` knows how the strategy's language writes a deadline; deadlines are measured
    against `this_year`, the current one unless given.
    """
    profile = profile or LanguageProfile.empty()
    this_year = this_year or date.today().year
    com_by_cand: dict[int, list[Commitment]] = {}
    for c in commitments:
        if c.candidate_id is not None:
            com_by_cand.setdefault(c.candidate_id, []).append(c)
    trail_by_id = {t.commitment.id: t for t in trail}
    pending: dict[int, list] = {}
    for lv in links:
        if lv.link.review_status == ReviewStatus.UNREVIEWED and lv.evidence:
            pending.setdefault(lv.link.commitment_id, []).append(lv)
    # Same title and kind make one display row, keeping every source mention in it.
    groups: dict[tuple[str, str], list[PolicyCandidate]] = {}
    for c in cands:
        groups.setdefault(promise_key(c.normalized_title, c.suggested_type), []).append(c)
    rows = []
    for group in groups.values():
        # mentions with something to say come first, so a row shows real wording, not its heading;
        # the row keeps its first mention's id, so links to it stay valid
        first, group = group[0], sorted(group, key=is_heading)
        coms = [m for c in group for m in com_by_cand.get(c.id, [])]
        trails = [trail_by_id[m.id] for m in coms if m.id in trail_by_id]
        row = Row(id=saved_id(first.id), title=first.normalized_title,
                  kind=group[0].suggested_type.value, group=group, commitments=coms,
                  trail=trails, pending=[lv for m in coms for lv in pending.get(m.id, [])],
                  evidence=sum(len(t.evidence) for t in trails),
                  done_at=max((m.done_at for m in coms if m.done_at), default=None),
                  contract_changed=any(t.contract_changed for t in trails),
                  # a commitment Jev reads as a goal or a heading isn't searched
                  searchable=group[0].suggested_type in SEARCHABLE
                  and (not coms or any(worth_searching(c.checkable) for c in coms)))
        row.stage = _stage(row)
        row.verdict = _verdict(row)
        row.searched = _covered(row)
        row.deadline_year = _deadline_year(row, profile)
        row.deadline = _deadline(row, this_year)
        row.topic = profile.topic(display_title(row.title))
        # a row that already holds a commitment is never only a heading
        row.heading = (row.stage == "confirm" and not coms
                       and all(is_heading(c) for c in group))
        rows.append(row)
    # by a row's earliest page, whatever order its mentions are shown in (the app does the same)
    return sorted(rows, key=lambda r: (KIND_ORDER.index(r.kind),
                                       min(c.source_page for c in r.group)))


def commitments_of_promises(cands: list[PolicyCandidate],
                            commitments: list[Commitment]) -> dict[int, list[int]]:
    """Return each promise's id, the one of its row, with the ids of its commitments."""
    return {row.id: [saved_id(c.id) for c in row.commitments]
            for row in build_rows(cands, commitments, [], [])}


def saved_promises(policy: PolicyRepository) -> dict[int, list[int]]:
    """Return `commitments_of_promises` for everything that is stored."""
    return commitments_of_promises(policy.candidates(), policy.commitments())


def stage_counts(rows: list[Row]) -> dict[str, int]:
    """Return how many rows sit in each stage."""
    return {s: sum(r.stage == s for r in rows) for s in STAGES}


def matches_filter(row: Row, stage: str, kind: str, q: str, headings: bool = False) -> bool:
    """Tell whether a row passes the stage, type and search filters. "all" hides rejected rows,
    and headings are left out unless asked for."""
    if row.heading and not headings:
        return False
    if (stage == "all" and row.stage == "rejected") or stage not in ("all", row.stage):
        return False
    if kind != "all" and row.kind != kind:
        return False
    q = q.strip().lower()
    return not q or q in row.title.lower() or any(
        q in " ".join((said or "").lower().split())
        for c in row.group for said in (c.text, c.code, c.source_excerpt))
