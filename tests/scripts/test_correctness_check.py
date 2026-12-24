"""the correctness check on a small invented strategy"""

import copy

import correctness_check as check
import correctness_guide as guide
import pytest
from openpyxl import load_workbook


def promise(n: int, verdict: str | None = "gap", title: str = "") -> dict:
    title = title or f"Invented promise number {n}"
    return {"id": n, "title": title, "kind": "measure", "verdict": verdict,
            "commitments": [{"id": 1000 + n, "candidate_id": n}],
            "group": [{"id": n, "document_id": 1, "source_page": 5 + n % 3,
                       "normalized_title": title, "review_status": "accepted",
                       "source_excerpt": f"= The town will build bench {n} beside the old mill"}]}


def link(n: int, relationship: str, of: int | None = None) -> dict:
    return {"link": {"commitment_id": 1000 + (of or n), "id": n, "review_status": "unreviewed",
                     "relationship": None, "suggested_relationship": relationship},
            "evidence": {"url": f"https://www.town.example/news/{n}/?ver=1",
                         "snippet": f"## News\n\nBench {n} now stands beside the old mill."}}


@pytest.fixture
def app() -> dict:
    rows = [promise(n, "gap" if n % 2 else "review") for n in range(1, 13)]
    links = [link(n, list(guide.RELATIONS)[n % 5]) for n in range(1, 11)]
    return {"all": rows, "rows": rows, "links": links,
            "documents": {"1": "https://town.example/strategy.pdf"}}


@pytest.fixture
def sample(app) -> dict:
    """both rounds, as if people had confirmed every promise"""
    return (check.sample_promises(app, list(range(5, 25)), 7)
            | check.sample_evidence(app["rows"], app, 7))


def filled(sample, path, fill=lambda book: None, book=check.promises_book):
    """the drawn workbook with somebody's answers, read back"""
    book(sample).save(path)
    book = load_workbook(path)
    fill(book)
    book.save(path)
    return check.read_labels(path, sample)


def write(book, tab: str, row: int, **answers) -> None:
    sheet = book[tab]
    at = {c.value: c.column for c in sheet[1]}
    for name, value in answers.items():
        sheet.cell(row, at[getattr(check, name)], value)


def test_a_draw_can_be_repeated(app, sample):
    again = check.sample_promises(app, list(range(5, 25)), 7)
    assert again == {k: sample[k] for k in ("Promises", "pages")}
    assert len(sample["pages"]) == 15 and sum(p["who"] == "Both" for p in sample["pages"]) == 5
    assert {p["who"] for p in sample["Promises"]} == {"Both"}
    assert {i["row"]: i["gap"] for i in sample["Evidence"]} == {
        n: n % 2 == 1 for n in range(1, 13)}


def test_only_confirmed_promises_get_into_round_2(app, sample, tmp_path):
    at = {i["row"]: n for n, i in enumerate(sample["Promises"], 2)}
    page = app["rows"][6]["group"][0]["source_page"]  # of promise 7

    def anna(book):
        for row, kind in ((1, guide.TARGET), (2, guide.ACTION), (3, guide.GOAL),
                          (4, guide.NO_PROMISE), (5, guide.ACTION), (6, guide.GOAL)):
            write(book, "Promises", at[row], KIND=kind)
        write(book, guide.MISSED, 2, ON_PAGE=page, KIND=guide.ACTION,
              WORDS="The town will build bench 7 beside the old mill")
        write(book, guide.MISSED, 3, ON_PAGE=page, KIND=guide.ACTION, WORDS="A new well is dug")

    def bence(book):
        for row, kind in ((1, guide.ACTION), (5, guide.NO_PROMISE), (6, guide.NO_PROMISE)):
            write(book, "Promises", at[row], KIND=kind)
    people = [filled(sample, tmp_path / "a.xlsx", anna), filled(sample, tmp_path / "b.xlsx", bence)]
    rows, disputed = check.confirmed_promises(people, sample, app)
    assert [r["id"] for r in rows] == [1, 2, 7]
    assert disputed == [
        "Invented promise number 5: a says Concrete action, b says Not a promise"]
    drawn = check.sample_evidence(rows, app, 7)
    assert {i["row"] for tab in drawn.values() for i in tab} == {1, 2, 7}
    # what the app no longer shows can't be looked for
    app["rows"] = app["rows"][1:]
    assert [r["id"] for r in check.confirmed_promises(people, sample, app)[0]] == [2, 7]


def test_passages_are_balanced_over_the_labels_and_promises(app):
    app["links"] = [link(n, "supporting") for n in range(1, 11)] + [
        link(20, "budget", of=1), link(21, "budget", of=1), link(22, "budget", of=11)]
    assert len(check.sample_evidence(app["rows"], app, 7)["Passages"]) == 13
    first_six = check.balanced(app["rows"], app, check.random.Random(1), 6)
    assert [check.label(l) for _, l in first_six].count("Budget") == 3
    assert len({r["id"] for r, _ in first_six[:4]}) == 4


def test_the_workbooks_dont_say_what_the_app_thinks(sample, tmp_path):
    check.promises_book(sample).save(tmp_path / "promises.xlsx")
    check.evidence_book(sample).save(tmp_path / "evidence.xlsx")
    promises, evidence = (load_workbook(tmp_path / f"{n}.xlsx") for n in ("promises", "evidence"))
    assert promises.sheetnames == ["Start here", guide.MISSED, "Promises"]
    assert evidence.sheetnames == ["Start here", "Evidence", "Passages"]
    assert not any("evidence" in str(c.value).lower()
                   for s in promises for row in s.iter_rows() for c in row)
    sheets = promises.worksheets[1:] + evidence.worksheets[1:]
    assert all(s.sheet_state == "visible" for s in sheets)
    cells = [c for s in sheets for row in s.iter_rows() for c in row]
    assert not any(c.comment for c in cells)
    said = {str(c.value) for c in cells if c.value is not None}
    assert not said & {"gap", "review", "measure", "True", "False",
                       *guide.RELATIONS, *guide.RELATIONS.values()}
    # a quote that starts with "=" stays a text
    quote = promises["Promises"]["E2"]
    assert quote.value.startswith("= The town") and quote.data_type == "s"
    page = promises["Promises"]["C2"]
    assert page.hyperlink.location == f"page={page.value}"


def test_a_long_passage_loses_its_line_breaks_to_stay_in_sight():
    assert check.fitting("a\nb", 110) == "a\nb"
    assert check.fitting("a\n" * 40, 110) == " ".join("a" * 40)


def test_round_2_can_be_drawn_without_passages(app, sample, tmp_path):
    app["links"] = []
    drawn = check.sample_evidence(app["rows"], app, 7)
    assert drawn["Evidence"] and drawn["Passages"] == []
    assert filled(drawn, tmp_path / "a.xlsx", book=check.evidence_book)["Passages"] == {}


def test_a_quote_inside_another_never_cuts_a_number():
    assert not check.same_words("Build bench 1", "Build bench 10 by the mill")
    assert not check.same_words("0 trees planted", "In all 10 trees planted")
    assert check.same_words("Build bench 1", "Build ben ch 1 by the mill")
    assert check.same_words("Build bench", "Build bench 10 by the mill")


def test_links_to_one_page_have_one_address():
    page = check.address("https://www.town.example/h%C3%ADrek/?p=10&ver=2")
    assert page == check.address(" town.example/hírek?p=10#top")
    assert page != check.address("https://town.example/hírek?p=20")


def test_an_empty_workbook_has_no_labels(app, sample, tmp_path):
    empty = [filled(sample, tmp_path / "a.xlsx"),
             filled(sample, tmp_path / "b.xlsx", book=check.evidence_book)]
    assert check.score_missed(empty, app) == ([], [])
    for part in (check.score_promises, check.score_search, check.score_gaps, check.score_labels):
        assert part(empty, sample, app) == []
    assert check.score_people(empty, sample) == []
    assert check.confirmed_promises(empty, sample, app) == ([], [])


def test_an_unknown_value_is_refused_with_its_row(sample, tmp_path):
    with pytest.raises(SystemExit, match=r"a\.xlsx, Promises, row 2: 'Maybe'"):
        filled(sample, tmp_path / "a.xlsx", lambda b: write(b, "Promises", 2, KIND="Maybe"))


def test_answers_to_another_draw_are_refused(sample, tmp_path):
    path = tmp_path / "a.xlsx"
    filled(sample, path, lambda b: write(b, "Promises", 2, KIND=guide.GOAL))
    other = copy.deepcopy(sample)
    other["Promises"][0]["title"] = "Something else"
    for wrong in (other, {"Evidence": sample["Evidence"]}):
        with pytest.raises(SystemExit, match="these aren't the sample's rows"):
            check.read_labels(path, wrong)


def test_promises_count_while_the_app_lists_them(app, sample, tmp_path):
    def fill(book):
        for row, kind in enumerate((guide.TARGET, guide.ACTION, guide.GOAL, guide.NO_PROMISE), 2):
            write(book, "Promises", row, KIND=kind, FITS="Yes")
    anna = filled(sample, tmp_path / "a.xlsx", fill)
    assert check.score_promises([anna], sample, app) == [
        "  targets and actions: 2 of 4 (50%, likely 15% to 85%)",
        "  with broad goals: 3 of 4 (75%, likely 30% to 95%)",
        "  title fits the quote: 4 of 4 (100%, likely 51% to 100%)"]
    # the app drops what isn't a promise and renumbers another row
    dropped, renumbered = (sample["Promises"][n]["row"] for n in (3, 0))
    app["rows"] = [r | {"id": 900} if r["id"] == renumbered else r for r in app["rows"]
                   if r["id"] != dropped]
    lines = check.score_promises([anna], sample, app)
    assert "targets and actions: 2 of 3" in lines[0] and "quote: 3 of 3" in lines[2]
    assert lines[3] == "  1 labelled entries are no longer on the site, not counted"


def test_soft_promises_can_be_left_out(app, sample, tmp_path):
    page = sample["pages"][0]["page"]
    app["rows"][0]["group"][0]["source_page"] = page

    def fill(book):
        for row, (kind, wording) in enumerate((
                (guide.TARGET, "Firm"), (guide.ACTION, "Soft"), (guide.ACTION, None),
                (guide.NO_PROMISE, None)), 2):
            write(book, "Promises", row, KIND=kind, WORDING=wording)
        write(book, guide.MISSED, 2, FINISHED="Yes", ON_PAGE=page, KIND=guide.ACTION,
              WORDS="The town will build bench 1 beside the old mill", WORDING="Firm")
        write(book, guide.MISSED, 3, ON_PAGE=page, KIND=guide.ACTION, WORDS="A new well is dug",
              WORDING="Soft")
        write(book, guide.MISSED, 4, ON_PAGE=page, KIND=guide.ACTION, WORDS="An old road is paved")
    anna = filled(sample, tmp_path / "a.xlsx", fill)
    entries = check.score_promises([anna], sample, app)
    assert "targets and actions: 3 of 4" in entries[0]
    assert "without soft ones: 1 of 3" in entries[1]
    assert entries[1].endswith("1 without a wording left out")
    listed, _ = check.score_missed([anna], app)
    assert "targets and actions: 1 of 3" in listed[0]
    assert "without soft ones: 1 of 1" in listed[1]


def test_missed_promises_need_a_finished_page(app, sample, tmp_path):
    app["rows"][0]["group"][0]["source_page"] = page = sample["pages"][0]["page"]

    def fill(book):
        write(book, guide.MISSED, 2, FINISHED="Yes")
        write(book, guide.MISSED, 2, ON_PAGE=page, KIND=guide.ACTION,
              WORDS="The town will build ben-\nch 1 beside the old mill")
        write(book, guide.MISSED, 3, ON_PAGE=page, WORDS="A new well is dug", KIND=guide.GOAL)
        write(book, guide.MISSED, 4, ON_PAGE=sample["pages"][1]["page"], WORDS="Not finished",
              KIND=guide.GOAL)
        write(book, guide.MISSED, 5, WORDS="No page")
    answer, details = check.score_missed([filled(sample, tmp_path / "a.xlsx", fill)], app)
    assert "targets and actions: 1 of 1" in answer[0] and "with broad goals: 1 of 2" in answer[1]
    assert details[:3] == [
        "Pages finished: 1", "1 lines without a page, words or kind aren't counted",
        "Lines on pages nobody marked as finished aren't counted: "
        f"{sample['pages'][1]['page']}"]
    assert details[-1] == f"  page {page}, broad goal: A new well is dug"


def test_search_counts_every_source_the_app_found(app, sample, tmp_path):
    rows = {i["row"]: n for n, i in enumerate(sample["Evidence"], 2)}
    # found and then rejected in Review, or called unrelated: the search still found it
    app["links"][0]["link"] |= {"review_status": "rejected",
                                "suggested_relationship": "probably_unrelated"}

    def fill(book):
        write(book, "Evidence", rows[1], OUTCOME="Fully done", SOURCE="town.example/news/1#top")
        write(book, "Evidence", rows[3], OUTCOME="Partly done",
              QUOTE="bench 3 now stands beside the old mill")
        write(book, "Evidence", rows[5], OUTCOME="Fully done", SOURCE="https://b.example/5")
        write(book, "Evidence", rows[7], OUTCOME="No evidence found")
        write(book, "Evidence", rows[9], OUTCOME="Too vague to check")
        write(book, "Evidence", rows[11], OUTCOME="Not done", SOURCE="https://b.example/11")
        write(book, "Evidence", rows[2], OUTCOME="Fully done")
    anna = filled(sample, tmp_path / "a.xlsx", fill, check.evidence_book)
    search = "\n".join(check.score_search([anna], sample, app))
    assert "the same source or passage: 2 of 3" in search
    assert "1 with proof but no source" in search and "https://b.example/5" in search
    assert "unrelated" not in search
    # only the odd promises have no evidence on the site
    gaps = check.score_gaps([anna], sample, app)
    assert "a person found proof: 3 of 4" in gaps[0]
    assert gaps[1:] == ["  not counted: 1 not done", "  not counted: 1 too vague to check"]


def test_labels_are_scored_against_what_the_app_says_now(app, sample, tmp_path):
    first = sample["Passages"][0]
    anna = filled(sample, tmp_path / "a.xlsx", lambda b: [
        write(b, "Passages", n, RELATION=i["label"])
        for n, i in enumerate(sample["Passages"][:3], 2)], check.evidence_book)
    assert "Kappa: 1.00" in check.score_labels([anna], sample, app)
    for l in app["links"]:
        if l["link"]["commitment_id"] == first["commitment"]:
            l["evidence"]["snippet"] = "another passage"
    assert ("1 labelled passages the app no longer shows aren't counted"
            in check.score_labels([anna], sample, app))


def test_the_first_file_counts_and_conflicts_are_listed(app, sample, tmp_path):
    page = next(p["page"] for p in sample["pages"] if p["who"] == "Both")

    def fill(name, kinds, words):
        def fill_book(book):
            book["Start here"][check.NAME_CELL] = name
            for row, kind in enumerate(kinds, 2):
                write(book, "Promises", row, KIND=kind)
            write(book, guide.MISSED, 2 + [p["page"] for p in sample["pages"]].index(page),
                  FINISHED="Yes")
            for row, said in enumerate(words, 2):
                write(book, guide.MISSED, row, ON_PAGE=page, KIND=guide.ACTION, WORDS=said)
        return fill_book
    both = "The town will build bench 7 beside the old mill"
    anna = filled(sample, tmp_path / "a.xlsx", fill(
        "Anna", [guide.GOAL, guide.ACTION, guide.TARGET], [both, "A new well is dug"]))
    bence = filled(sample, tmp_path / "b.xlsx", fill(
        "Bence", [guide.GOAL, guide.GOAL, guide.ACTION], [both]))
    lines = check.score_people([anna, bence], sample)
    assert lines[0].startswith("Anna and Bence, Promises, a promise or not the same: 2 of 3")
    assert "about 74%" in lines[1]
    assert lines[2].startswith("Anna and Bence, Promises, Kind the same: 1 of 3")
    assert "lines the other one wrote too: 2 of 3" in lines[3]
    key = sample["Promises"][1]["id"]
    assert f"  {key}: Anna says Concrete action, Bence says Broad goal" in lines
    assert lines[-1] == f"  page {page}, only one wrote: A new well is dug"
    assert check.first([anna, bence], "Promises", check.KIND)[key][check.KIND] == guide.ACTION


def test_a_draw_never_overwrites_files(tmp_path):
    assert check.new_files(tmp_path / "new", "promises.xlsx")[0].name == "promises.xlsx"
    (tmp_path / "sample.json").touch()
    with pytest.raises(SystemExit, match=r"sample\.json is already there"):
        check.new_files(tmp_path, "evidence.xlsx")


def test_a_models_saved_items_stand_in_for_the_site(app, sample, tmp_path):
    page = sample["pages"][0]["page"]

    def fill(book):
        write(book, guide.MISSED, 2, FINISHED="Yes", ON_PAGE=page, KIND=guide.ACTION,
              WORDS="The town will build a bench beside the old mill")
        write(book, guide.MISSED, 3, ON_PAGE=page, KIND=guide.GOAL, WORDS="The town gets greener")
        write(book, guide.MISSED, 4, ON_PAGE=page, KIND=guide.ACTION, WORDS="A new well is dug")
    anna = filled(sample, tmp_path / "a.xlsx", fill)
    items = [{"page": at, "title": title, "quote": quote} for at, title, quote in (
        (page, "Bench", "The town will build a bench beside the old mill"),
        (page, "Greener", "The town gets greener"), (page, "Rain", "It may rain less by 2050"),
        (page + 1, "Elsewhere", "Not on a finished page"))]
    text = "\n".join(check.score_model([anna], {
        "model": "M", "revision": "0123456789", "prompt": "today", "seconds": 120, "pages": 9,
        "unread": [page], "items": items}))
    assert "M at 0123456, prompt “today”, 2 minutes" in text
    assert "1 of 9 pages, 1 of them finished by people" in text
    assert "  targets and actions: 1 of 2" in text and "  as targets or actions: 1 of 3" in text
    assert text.count("  with broad goals: 2 of 3") == 2
    assert "A new well is dug" in text and "Rain: It may rain less by 2050" in text
    assert "Elsewhere" not in text
