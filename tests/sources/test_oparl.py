"""a council's papers through OParl, offline: a fake endpoint shaped like Münster's SessionNet"""

import json
from datetime import date

from paper_trail.sources import oparl

H = "oparl.x.de"
PAPERS = f"https://{H}/bodies/0001/papers"


def _paper(ref, name, day, main=None, aux=(), deleted=False):
    file = lambda n, label="": {"accessUrl": f"https://{H}/files/{n}.pdf", "name": label}  # noqa: E731
    return {"reference": ref, "name": name, "date": day, "deleted": deleted,
            "mainFile": file(main) if main else None,
            "auxiliaryFile": [file(n, label) for n, label in aux]}


def _endpoint(pages, oparl_type="https://schema.oparl.org/1.1/System"):
    served = {
        f"https://{H}/system": {"type": oparl_type, "body": f"https://{H}/bodies"},
        f"https://{H}/bodies": {"data": [{"paper": PAPERS}]},
    }
    for n, (papers, following) in enumerate(pages):
        url = PAPERS if n == 0 else f"{PAPERS}?page={n + 1}"
        served[url] = {"data": papers, "links": {"next": following} if following else {}}
    asked = []

    def read(url, domains):
        asked.append(url)
        assert domains == {H}
        found = served.get(url)
        return json.dumps(found).encode() if found is not None else None
    return read, asked


def test_every_file_of_every_paper_under_the_paper_s_name_page_by_page():
    read, asked = _endpoint([
        ([_paper("V/0534/2026/1", "Baubeschluss  Matthias-Claudius-Schule", "2026-12-08",
                 aux=[(1, "Vorlage"), (2, "Anlage 1 Lageplan")])], f"{PAPERS}?page=2"),
        ([_paper("V/0770/2019", "Handlungsprogramm Klimaschutz 2030", "2019-09-25", main=3),
          _paper("V/0001/2020", "zurückgezogen", "2020-01-01", main=4, deleted=True)], None),
    ])
    waits = []
    entries = list(oparl.list_papers(H, read=read, sleep=waits.append))
    assert [(e.url.rsplit("/", 1)[-1], e.title, e.listed_on, e.kind) for e in entries] == [
        ("1.pdf", "Baubeschluss Matthias-Claudius-Schule (V/0534/2026/1) – Vorlage",
         date(2026, 12, 8), "document"),
        ("2.pdf", "Baubeschluss Matthias-Claudius-Schule (V/0534/2026/1) – Anlage 1 Lageplan",
         date(2026, 12, 8), "document"),
        ("3.pdf", "Handlungsprogramm Klimaschutz 2030 (V/0770/2019)", date(2019, 9, 25),
         "document"),
    ]
    assert waits == [1.0]  # a pause between pages of the listing
    assert asked[-1] == f"{PAPERS}?page=2"


def test_since_asks_the_endpoint_for_only_the_newer_papers():
    read, asked = _endpoint([([], None)])
    since_url = f"{PAPERS}?created_since=2021-01-01T00%3A00%3A00%2B00%3A00"
    def reading(url, domains):
        return read(PAPERS if url == since_url else url, domains)
    seen = []
    list(oparl.list_papers(H, date(2021, 1, 1), read=lambda u, d: seen.append(u) or reading(u, d)))
    assert since_url in seen


def test_a_file_on_another_host_is_left_to_that_host():
    paper = _paper("V/1/2025", "Radweg", "2025-03-01")
    paper["auxiliaryFile"] = [{"accessUrl": "https://www.x.de/files/9.pdf"},
                              {"accessUrl": f"https://{H}/files/8.pdf"}]
    read, _ = _endpoint([([paper], None)])
    assert [e.url for e in oparl.list_papers(H, read=read)] == [f"https://{H}/files/8.pdf"]


def test_a_host_that_is_not_oparl_is_listed_through_its_sitemaps(monkeypatch):
    from paper_trail.services import corpus_service
    read, _ = _endpoint([], oparl_type="text/html")
    assert oparl.system(H, read) is None
    monkeypatch.setattr(oparl, "system", lambda host: None)
    monkeypatch.setattr(corpus_service.sitemaps, "list_site", lambda host: iter(["sitemaps"]))
    assert list(corpus_service.list_any(H)) == ["sitemaps"]


def test_the_date_filter_joins_a_query_the_paper_list_already_has():
    assert oparl._since(f"{PAPERS}?body=2", date(2021, 1, 1)) == (
        f"{PAPERS}?body=2&created_since=2021-01-01T00%3A00%3A00%2B00%3A00")


def test_bodies_are_paged_too():
    second = f"https://{H}/bodies?page=2"
    papers2 = f"https://{H}/bodies/0002/papers"
    served = {
        f"https://{H}/system": {"type": "https://schema.oparl.org/1.1/System",
                                "body": f"https://{H}/bodies"},
        f"https://{H}/bodies": {"data": [{"paper": PAPERS}], "links": {"next": second}},
        second: {"data": [{"paper": papers2}]},
        PAPERS: {"data": [_paper("V/1/2025", "Eins", "2025-01-01", main=1)]},
        papers2: {"data": [_paper("V/2/2025", "Zwei", "2025-01-02", main=2)]},
    }
    read = lambda url, domains: json.dumps(served[url]).encode() if url in served else None  # noqa: E731
    assert [e.title for e in oparl.list_papers(H, read=read, sleep=lambda _s: None)] == [
        "Eins (V/1/2025)", "Zwei (V/2/2025)"]


def test_a_failed_read_or_the_page_limit_is_no_finished_listing(monkeypatch):
    import pytest
    # page 2 answers 503: the listing raises, it doesn't end as if complete
    read, _ = _endpoint([([_paper("V/1/2025", "Eins", "2025-01-01", main=1)],
                          f"{PAPERS}?page=2")])
    listing = oparl.list_papers(H, read=read, sleep=lambda _s: None)
    assert next(listing).title == "Eins (V/1/2025)"
    with pytest.raises(oparl.OparlReadError):
        list(listing)
    # more pages than the limit allows: said, not swallowed
    monkeypatch.setattr(oparl, "MAX_PAGES", 1)
    read, _ = _endpoint([([], f"{PAPERS}?page=2"), ([], None)])
    with pytest.raises(oparl.ListingIncomplete):
        list(oparl.list_papers(H, read=read, sleep=lambda _s: None))

