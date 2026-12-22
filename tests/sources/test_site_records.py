"""a site's own record search, offline: what the site offers, many queries fused, cover pages"""

import pytest
import requests

from paper_trail.ml.queries import frame_words, keyword_queries, stem_prefix
from paper_trail.sources import fetch as fetching
from paper_trail.sources.site_records import SiteRecords, fuse
from paper_trail.sources.web_search import SearchHit

INDEX = {"routes": {"/wp/v2/posts": {}, "/wp/v2/dontesek": {}, "/wp/v2/munkatarsak": {},
                   "/wp/v2": {}}}


def _site(answers, totals=None):
    """a fake WordPress: the /wp-json/ index, then one list of records per (type, query),
    with how many match in all"""
    asked = []

    def get(url, domains):
        asked.append(url)
        if url.endswith("/wp-json/"):
            return INDEX, None
        for (base, word), rows in answers.items():
            if f"/wp/v2/{base}?" in url and f"search={word}&" in url:
                return rows, (totals or {}).get(word, len(rows))
        return [], 0
    return get, asked


def _row(link, title):
    return {"link": link, "title": {"rendered": title}}


def test_searches_only_the_record_types_the_site_offers_and_the_profile_names():
    get, asked = _site({})
    SiteRecords(["dontesek", "szerzodesek"], get=get).search("x.hu", ["fa"], 5)
    searched = sorted({u.split("/wp/v2/")[1].split("?")[0] for u in asked if "/wp/v2/" in u})
    # szerzodesek isn't on this site, munkatarsak (staff) isn't a record type
    assert searched == ["dontesek", "posts"]


def test_reads_a_sites_index_once():
    get, asked = _site({})
    records = SiteRecords(["dontesek"], get=get)
    records.search("x.hu", ["fa"], 5)
    records.search("x.hu", ["virág"], 5)
    assert sum(u.endswith("/wp-json/") for u in asked) == 1


def test_a_site_without_the_api_is_skipped_and_not_asked_again():
    asked = []

    def get(url, domains):
        asked.append(url)
        raise ValueError("not json")
    records = SiteRecords(["dontesek"], get=get)
    assert records.search("x.hu", ["fa"], 5).asked == 0
    assert records.search("x.hu", ["virág"], 5).hits == []
    assert len(asked) == 1


def test_a_site_that_could_not_be_reached_is_asked_again():
    calls = []

    def get(url, domains):
        calls.append(url)
        if len(calls) == 1:
            raise requests.ConnectionError("blip")
        return INDEX if url.endswith("/wp-json/") else [], None
    records = SiteRecords(["dontesek"], get=get)
    with pytest.raises(requests.ConnectionError):
        records.search("x.hu", ["fa"], 5)
    records.search("x.hu", ["fa"], 5)
    assert sum(u.endswith("/wp-json/") for u in calls) == 2


def test_records_found_by_several_queries_rank_first_and_titles_lose_their_markup():
    get, _ = _site({
        ("dontesek", "utcaf%C3%A1s%C3%ADt"): [
            _row("https://x.hu/a", "a"),
            _row("https://x.hu/b", "699/2025 &#8211; <b>utcafásítás</b>")],
        ("dontesek", "program"): [_row("https://x.hu/b", "b"), _row("https://x.hu/c", "c")],
    })
    hits = SiteRecords(["dontesek"], get=get).search("x.hu", ["utcafásít", "program"], 5).hits
    assert [h.url for h in hits] == ["https://x.hu/b", "https://x.hu/a", "https://x.hu/c"]
    assert hits[0].title == "699/2025 – utcafásítás"


def test_a_lone_word_matching_much_of_a_collection_is_left_out():
    get, _ = _site({("dontesek", "program"): [_row("https://x.hu/p", "p")],
                    ("dontesek", "bicikli+program"): [_row("https://x.hu/k", "k")]},
                   totals={"program": 900})
    hits = SiteRecords(["dontesek"], get=get).search("x.hu", ["bicikli program", "program"],
                                                     5).hits
    assert [h.url for h in hits] == ["https://x.hu/k"]


def _http_error(status):
    response = requests.Response()
    response.status_code = status
    return requests.HTTPError(response=response)


def test_a_temporary_error_on_the_index_is_not_remembered_as_no_api():
    calls = []

    def get(url, domains):
        calls.append(url)
        if len(calls) == 1:
            raise _http_error(503)
        return (INDEX, None) if url.endswith("/wp-json/") else ([], 0)
    records = SiteRecords(["dontesek"], get=get)
    with pytest.raises(requests.HTTPError):
        records.search("x.hu", ["fa"], 5)
    assert records.search("x.hu", ["fa"], 5).asked == 2  # posts and dontesek, once it answered


def test_a_404_on_the_index_means_no_api_and_is_remembered():
    calls = []

    def get(url, domains):
        calls.append(url)
        raise _http_error(404)
    records = SiteRecords(["dontesek"], get=get)
    assert records.search("x.hu", ["fa"], 5).asked == 0
    records.search("x.hu", ["fa"], 5)
    assert len(calls) == 1


def test_a_malformed_index_or_answer_is_no_crash():
    def get(url, domains):
        if url.endswith("/wp-json/"):
            return {"routes": None}, None
        return None, None
    assert SiteRecords(["dontesek"], get=get).search("x.hu", ["fa"], 5).asked == 0

    def get2(url, domains):
        if url.endswith("/wp-json/"):
            return INDEX, None
        if "search=fa" in url:
            rows = [{"link": "https://x.hu/a", "title": None}, {"title": {"rendered": "no link"}}]
            return rows, 2
        return None, None  # malformed: counts as a failed request
    found = SiteRecords(["dontesek"], get=get2).search("x.hu", ["fa", "virág"], 5)
    assert [h.url for h in found.hits] == ["https://x.hu/a"] and found.hits[0].title == ""
    assert (found.asked, found.failed) == (4, 2)


def test_every_record_request_failing_is_a_failed_search():
    def get(url, domains):
        if url.endswith("/wp-json/"):
            return INDEX, None
        raise requests.ConnectionError("down")
    with pytest.raises(requests.RequestException):
        SiteRecords(["dontesek"], get=get).search("x.hu", ["fa"], 5)


def test_fusion_keeps_each_record_once():
    a, b = SearchHit("u1", "", ""), SearchHit("u2", "", "")
    assert [h.url for h in fuse([[a, b], [b], [a]])] == ["u1", "u2"]


def test_a_word_framing_many_of_the_strategys_titles_is_never_searched_alone():
    titles = [f"{topic} kialakítása" for topic in ["Zöldtető", "Fasor", "Kert", "Járda", "Pad",
                                                   "Kút", "Tér", "Park", "Udvar", "Sáv"]]
    frame = frame_words(tuple(titles))
    assert frame == {"kialakít"}
    assert keyword_queries("Zöldtetős utasvárók kialakítása", frame=frame) == [
        "zöldte utasvá", "zöldte"]
    # with nothing else to pair it with, a frame word still narrows the topic word
    assert keyword_queries("Napelemek kialakítása", frame=frame) == ["napele kialakít", "napele"]


def test_keyword_queries_are_short_specific_and_stemmed():
    assert stem_prefix("utcafásítási") == "utcafásít"
    assert stem_prefix("kerékpáros") == "kerékpá"
    assert stem_prefix("program") == "program"
    title = "A1.2.2. Biztonságos kerékpáros infrastruktúra fejlesztése"
    queries = keyword_queries(title, {"fejlesztése"})
    assert queries == ["infrastrukt biztonsá", "infrastrukt"]
    # a code or a number is not a word to search for
    assert keyword_queries("M1.1.2") == []


TITLE = "699/2025 határozat az utcafásítási program III. üteméről"
VIEWER = '<iframe src="https://x.hu/pdfjs/web/viewer.html?file=https://x.hu/downloads/699.pdf?ver=1">'
DECISION = f"""<html><head><title>{TITLE}</title></head><body><main><h1>{TITLE}</h1>
<a href="/downloads/adatkezelesi-tajekoztato.pdf">Adatkezelés</a>
{VIEWER}</iframe>
</main></body></html>"""


def test_a_cover_page_comes_back_with_the_document_it_shows(monkeypatch):
    def download(url, domains, may=None):
        if url.endswith("699.pdf"):
            return fetching.Download(url, "application/pdf", None, b"%PDF")
        return fetching.Download(url, "text/html", "utf-8", DECISION.encode())

    monkeypatch.setattr(fetching, "_download", download)
    def read_pdf(url, content, parser=None):
        return fetching.FetchedPage(url, "699.pdf", "a Szigony utca fái")

    monkeypatch.setattr(fetching, "_read_pdf", read_pdf)
    page = fetching.fetch("https://x.hu/dontes/699/", ["x.hu"])
    assert page.url == "https://x.hu/dontes/699/"
    assert "utcafásítási program" in page.title
    assert page.text.endswith("a Szigony utca fái")


def test_a_cover_with_no_text_of_its_own_still_gives_the_document_and_its_query(monkeypatch):
    cover = (b'<html><head><title>699/2025</title></head><body>'
             b'<iframe src="/downloads/699.pdf?token=abc&amp;v=2"></iframe></body></html>')
    asked = []

    def download(url, domains, may=None):
        asked.append(url)
        if ".pdf" in url:
            return fetching.Download(url, "application/pdf", None, b"%PDF")
        return fetching.Download(url, "text/html", "utf-8", cover)

    monkeypatch.setattr(fetching, "_download", download)
    def read_pdf(url, content, parser=None):
        return fetching.FetchedPage(url, "699.pdf", "a döntés")

    monkeypatch.setattr(fetching, "_read_pdf", read_pdf)
    page = fetching.fetch("https://x.hu/dontes/699/", ["x.hu"])
    assert asked[-1] == "https://x.hu/downloads/699.pdf?token=abc&v=2"
    assert (page.url, page.title, page.text) == ("https://x.hu/dontes/699/", "699/2025", "a döntés")


def test_a_page_that_only_links_documents_stays_as_it_is(monkeypatch):
    html = DECISION.replace(VIEWER + "</iframe>", "").encode()
    monkeypatch.setattr(fetching, "_download",
                        lambda url, domains, may=None:
                        fetching.Download(url, "text/html", "utf-8", html))
    page = fetching.fetch("https://x.hu/dontes/699/", ["x.hu"])
    assert page is not None and "Szigony" not in page.text


def test_a_profile_chooses_how_site_search_stems_its_words():
    from paper_trail.ml.queries import stemmer_for

    snowball = stemmer_for("snowball", "german")
    assert keyword_queries("Ausbau der Photovoltaikanlagen", {"der"}, stem=snowball) == [
        "photovoltaikanlag ausbau", "photovoltaikanlag"]
    # the cut tuned on Hungarian, which a profile without the setting keeps
    assert stemmer_for("prefix:3", "hungarian")("kerékpáros") == "kerékpá"
