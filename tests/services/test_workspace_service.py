from types import SimpleNamespace

from paper_trail.domain.enums import CandidateType, ReviewStatus
from paper_trail.domain.models import Commitment, PolicyCandidate
from paper_trail.services.workspace_service import (
    build_rows,
    display_title,
    is_heading,
    matches_filter,
    stage_counts,
    strip_plan_code,
)


def cand(id, title="Fák ültetése", kind=CandidateType.MEASURE, status=ReviewStatus.UNREVIEWED,
         page=3, code=None):
    return PolicyCandidate(id=id, document_id=1, suggested_type=kind, text=f"{title} szöveg",
                           normalized_title=title, source_page=page,
                           source_excerpt=f"{title}: 2030-ig minden utcában megvalósul.",
                           review_status=status, code=code)


def link(commitment_id, status=ReviewStatus.UNREVIEWED, evidence=True):
    return SimpleNamespace(link=SimpleNamespace(commitment_id=commitment_id, review_status=status),
                           evidence=object() if evidence else None)


def trail_row(commitment_id, n_evidence):
    return SimpleNamespace(commitment=SimpleNamespace(id=commitment_id), contract_changed=False,
                           evidence=[1] * n_evidence,
                           status="unknown", relationships=["supporting"] * n_evidence)


def test_same_title_and_kind_is_one_row_with_every_mention():
    rows = build_rows([cand(1), cand(2, "**Fák ültetése.**", page=9), cand(3, "Napelemek")],
                      [], [], [])
    assert [[c.id for c in r.group] for r in rows] == [[1, 2], [3]]


def test_stage_follows_the_pipeline():
    acc, rej = ReviewStatus.ACCEPTED, ReviewStatus.REJECTED
    cands = [cand(1, "a"), cand(2, "b", status=rej), cand(3, "c", status=acc),
             cand(4, "d", status=acc), cand(5, "e", status=acc),
             cand(6, "f", kind=CandidateType.INDICATOR, status=acc)]
    from datetime import datetime
    coms = [Commitment(id=10 + i, candidate_id=i, kind=CandidateType.MEASURE, title="x",
                       searched_at=datetime(2026, 11, 29) if i == 4 else None)
            for i in (3, 4, 5, 6)]
    rows = build_rows(cands, coms, [link(13), link(14, ReviewStatus.ACCEPTED)],
                      [trail_row(14, 2)])
    assert {r.title: r.stage for r in rows} == {
        "a": "confirm", "b": "rejected", "c": "review", "d": "done", "e": "search",
        # Indicators aren't searched, so confirmed means done.
        "f": "done"}


def test_a_search_that_found_nothing_relevant_is_done_not_waiting_to_search():
    from datetime import datetime
    searched = Commitment(id=13, candidate_id=3, kind=CandidateType.MEASURE, title="x",
                          searched_at=datetime(2026, 11, 29))
    rows = build_rows([cand(3, "c", status=ReviewStatus.ACCEPTED)], [searched], [], [])
    assert rows[0].stage == "done" and rows[0].evidence == 0
    # a sibling whose search failed keeps the row waiting
    unsearched = Commitment(id=14, candidate_id=4, kind=CandidateType.MEASURE, title="x")
    rows = build_rows([cand(3, "c", status=ReviewStatus.ACCEPTED),
                       cand(4, "c", status=ReviewStatus.ACCEPTED)], [searched, unsearched], [], [])
    assert rows[0].stage == "search"
    # also when the searched sibling found evidence
    rows = build_rows([cand(3, "c", status=ReviewStatus.ACCEPTED),
                       cand(4, "c", status=ReviewStatus.ACCEPTED)], [searched, unsearched], [],
                      [trail_row(13, 2)])
    assert rows[0].evidence == 2 and rows[0].stage == "search"


def test_filters_hide_rejected_by_default_and_search_text_and_codes():
    rows = build_rows([cand(1, "Fák"), cand(2, "Napelem", status=ReviewStatus.REJECTED),
                       cand(3, "Esővíz", code="M1.2")], [], [], [])
    keep = lambda **kw: [r.title for r in rows if matches_filter(r, **kw)]  # noqa: E731
    assert keep(stage="all", kind="all", q="") == ["Fák", "Esővíz"]
    assert keep(stage="rejected", kind="all", q="") == ["Napelem"]
    assert keep(stage="all", kind="all", q="m1.2") == ["Esővíz"]
    assert keep(stage="all", kind="all", q="minden utcában") == ["Fák", "Esővíz"]  # their quotes
    assert keep(stage="all", kind="objective", q="") == []


def test_stage_counts_cover_every_row_whatever_the_filter():
    rows = build_rows([cand(1, "a"), cand(2, "b", status=ReviewStatus.REJECTED)], [], [], [])
    assert stage_counts(rows) == {"confirm": 1, "search": 0, "review": 0, "done": 0, "rejected": 1}


def test_display_title_strips_markdown_and_edge_punctuation():
    assert display_title("  **– Fák ültetése:** ") == "Fák ültetése"
    assert display_title(None) == ""


def _mention(i, title, quote, status=ReviewStatus.UNREVIEWED):
    return PolicyCandidate(id=i, document_id=1, suggested_type=CandidateType.OBJECTIVE, text=title,
                           normalized_title=title, source_page=6, source_excerpt=quote,
                           review_status=status)


def test_a_mention_that_is_only_its_heading_is_told_apart_from_a_real_commitment():
    assert is_heading(_mention(1, "Klímabarát város", "Stratégiai cél: Klímabarát város"))
    assert is_heading(_mention(2, "A1.1.1. Utca újra-tervezési program",
                               "A1.1.1. Utca újra-tervezési program"))
    assert is_heading(_mention(3, "Sz1.3 Tematikus cél: Fiatalok", "Sz1.3 Tematikus cél: Fiatalok"))
    assert not is_heading(_mention(4, "Gyors eredmények", "A megvalósítás kis kihívást jelent, "
                                   "viszonylag kevés forrással megoldható."))
    # short, but it says what will be done: words or a number after the title make a commitment
    assert not is_heading(_mention(5, "Fák ültetése", "Fák ültetése: 500 fát ültetünk."))
    assert not is_heading(_mention(6, "CO2 kibocsátás", "CO2 kibocsátás csökken 40%-kal"))
    # and a quote that doesn't contain the title is not taken for its heading
    assert not is_heading(_mention(7, "Zöld város", "Stratégiai cél: Kék város"))


def test_headings_wait_out_of_sight_until_asked_for_and_only_while_unconfirmed():
    rows = build_rows([_mention(1, "Zöld város", "Stratégiai cél: Zöld város"),
                       _mention(2, "Fák", "2030-ig 500 fát ültetünk a kerület utcáin.")],
                      [], [], [])
    assert [r.heading for r in rows] == [True, False]
    assert [r.title for r in rows if matches_filter(r, "confirm", "all", "")] == ["Fák"]
    assert len([r for r in rows if matches_filter(r, "confirm", "all", "", headings=True)]) == 2
    # once someone decided on it, a heading is a reviewed row like any other
    decided = build_rows([_mention(1, "Zöld város", "Stratégiai cél: Zöld város",
                                   ReviewStatus.REJECTED)], [], [], [])
    assert decided[0].heading is False
    # one heading mention confirmed, another still open: the row holds a commitment, it stays
    confirmed = Commitment(id=9, kind=CandidateType.OBJECTIVE, title="Zöld város", candidate_id=1)
    mixed = build_rows([_mention(1, "Zöld város", "Stratégiai cél: Zöld város",
                                 ReviewStatus.ACCEPTED),
                        _mention(2, "Zöld város", "Stratégiai cél: Zöld város")],
                       [confirmed], [], [])
    assert mixed[0].stage == "confirm" and mixed[0].heading is False


def test_the_plan_code_comes_off_a_title():
    assert strip_plan_code("M1.1.1 Épületenergia programok") == "Épületenergia programok"
    assert strip_plan_code("A1.2.2. Minden fa érték!") == "Minden fa érték!"
    assert strip_plan_code("Klímabarát város") == "Klímabarát város"
    assert strip_plan_code("2.2.1 Zöld udvarok") == "Zöld udvarok"
    # a bare number is part of the title, not a code
    assert strip_plan_code("500 méteres zöldterület") == "500 méteres zöldterület"


def test_a_row_shows_its_real_wording_before_its_heading_but_keeps_its_id():
    rows = build_rows([_mention(1, "Zöld város", "Stratégiai cél: Zöld város"),
                       _mention(2, "Zöld város", "Zöld város: 2030-ig minden utcán fasor lesz.")],
                      [], [], [])
    assert rows[0].id == 1 and not rows[0].heading
    assert [c.id for c in rows[0].group] == [2, 1]


def test_rows_keep_their_place_by_their_earliest_page():
    def at(i, title, quote, page):
        return PolicyCandidate(id=i, document_id=1, suggested_type=CandidateType.OBJECTIVE,
                               text=title, normalized_title=title, source_page=page,
                               source_excerpt=quote)
    rows = build_rows([at(1, "Zöld város", "Stratégiai cél: Zöld város", 1),
                       at(2, "Zöld város", "Zöld város: 2030-ig fasor lesz.", 10),
                       at(3, "Fák", "Fák: 500 fát ültetünk.", 5)], [], [], [])
    # the heading on page 1 still places its row first, though its page 10 wording is shown first
    assert [r.title for r in rows] == ["Zöld város", "Fák"]


def test_a_commitment_jev_reads_as_a_goal_is_not_waiting_to_be_searched():
    from datetime import datetime
    acc = ReviewStatus.ACCEPTED
    goal = Commitment(id=13, candidate_id=3, kind=CandidateType.MEASURE, title="x", checkable=0.1)
    (row,) = build_rows([cand(3, "c", status=acc)], [goal], [], [])
    assert row.stage == "done" and not row.searchable
    # beside a searched sibling, the row is done too: the goal won't ever be searched
    searched = Commitment(id=14, candidate_id=4, kind=CandidateType.MEASURE, title="x",
                          searched_at=datetime(2026, 11, 29))
    (row,) = build_rows([cand(3, "c", status=acc), cand(4, "c", status=acc)], [goal, searched],
                        [], [])
    assert row.stage == "done" and row.searchable
    unsure = Commitment(id=15, candidate_id=5, kind=CandidateType.MEASURE, title="y", checkable=0.5)
    assert build_rows([cand(5, "y", status=acc)], [unsure], [], [])[0].stage == "search"


def test_the_verdict_counts_only_evidence_a_person_accepted():
    from datetime import datetime

    acc = ReviewStatus.ACCEPTED
    searched = datetime(2026, 11, 29)

    def one(stage_links=(), trail=(), **com):
        c = Commitment(id=20, candidate_id=9, kind=CandidateType.MEASURE, title="x", **com)
        return build_rows([cand(9, "x", status=acc)], [c], list(stage_links), list(trail))[0]

    def trail(*sources):
        """accepted sources, each (what a person confirmed it as, whether the city wrote it)"""
        return SimpleNamespace(
            commitment=SimpleNamespace(id=20), status="completed", contract_changed=False,
            evidence=[SimpleNamespace(progress_report=city) for _, city in sources],
            relationships=[relationship for relationship, _ in sources])

    def verdict(*sources, **com):
        return one(trail=[trail(*sources)], searched_at=searched, **com).verdict

    city, other = ("direct_implementation", True), ("direct_implementation", False)
    # a source saying "completed" is progress: only a person says the whole promise is done
    assert verdict(other) == "progress"
    assert verdict(("budget", False)) == "progress"
    assert verdict(city) == verdict(city, ("supporting", False)) == "reported"
    assert verdict(city, other) == verdict(city, ("budget", False)) == "progress"
    for sources in ([city], [other], [city, other]):
        assert verdict(*sources, done_at=searched) == "done"
    # a plan is confirmed as supporting: no sign the work is moving
    assert verdict(("supporting", False)) == verdict(("related_but_indirect", True)) == "gap"
    # a suggested match is open work, not progress
    assert one(stage_links=[link(20)]).verdict == "review"
    assert one().verdict == "unsearched"
    assert one(searched_at=searched).verdict == "gap"
    assert one(checkable=0.1).verdict is None  # nothing to look for
    assert build_rows([cand(5, "y")], [], [], [])[0].verdict is None  # still to confirm


def test_search_coverage_is_its_own_fact_not_the_verdict():
    from datetime import datetime

    acc = ReviewStatus.ACCEPTED
    searched = Commitment(id=30, candidate_id=7, kind=CandidateType.MEASURE, title="z",
                          searched_at=datetime(2026, 11, 29))
    unsearched = Commitment(id=31, candidate_id=8, kind=CandidateType.MEASURE, title="z")
    # one commitment has a match to review, its sibling was never searched
    (row,) = build_rows([cand(7, "z", status=acc), cand(8, "z", status=acc)],
                        [searched, unsearched], [link(30)], [])
    assert row.verdict == "review" and not row.searched
    (row,) = build_rows([cand(7, "z", status=acc)], [searched], [link(30)], [])
    assert row.verdict == "review" and row.searched


def test_deadlines_come_from_the_quote_and_never_from_a_finished_or_untracked_row():
    from datetime import datetime

    from tests.profiles import HU

    acc = ReviewStatus.ACCEPTED

    def one(quote, **com):
        c = Commitment(id=40, candidate_id=9, kind=CandidateType.MEASURE, title="x", **com)
        mention = cand(9, "x", status=acc)
        mention.source_excerpt = quote
        return build_rows([mention], [c], [], [], HU, this_year=2026)[0]

    assert (one("500 fa 2025-ig").deadline_year, one("500 fa 2025-ig").deadline) == (2025, "passed")
    assert one("500 fa 2026 végéig").deadline == "soon"  # the year isn't over yet
    assert one("500 fa 2027. december 31-ig").deadline == "soon"
    assert one("500 fa 2030-ig").deadline == "later"
    # a promise in stages is late only once its last year is over
    assert one("40% 2025-ig, 80% 2030-ra").deadline == "later"
    # a year that isn't a deadline isn't read as one
    assert one("A 2020. évi felmérés szerint 500 fa").deadline is None
    # a year recorded with the commitment wins over its quote
    assert one("500 fa 2025-ig", deadline_year=2030).deadline == "later"
    # a second confirmed mention of the same promise counts, a rejected one doesn't
    mentions = [cand(9, "x", status=acc), cand(10, "x", status=acc),
                cand(11, "x", status=ReviewStatus.REJECTED)]
    quotes = ["500 fa", "500 fa 2025-ig", "500 fa 2040-ig"]
    for mention, quote in zip(mentions, quotes, strict=True):
        mention.source_excerpt = quote
    com = Commitment(id=40, candidate_id=9, kind=CandidateType.MEASURE, title="x")
    assert build_rows(mentions, [com], [], [], HU, this_year=2026)[0].deadline_year == 2025
    assert one("500 fa 2025-ig", done_at=datetime(2026, 11, 29)).deadline is None
    assert one("500 fa 2025-ig", checkable=0.1).deadline is None  # nothing to look for
