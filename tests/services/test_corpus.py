"""a site's documents into the corpus: listed, read newest first by kind, indexed, linked
documents listed in turn; offline"""

from datetime import date

from paper_trail.ml.embeddings import HashingProvider
from paper_trail.repositories.corpus import CorpusItem, CorpusRepository
from paper_trail.services.corpus_service import CorpusService, canonical
from paper_trail.services.evidence_service import EvidenceService
from paper_trail.sources.fetch import FetchedPage
from paper_trail.sources.office import DoclingMissing, UnsupportedFormat
from paper_trail.sources.sitemaps import Entry, RobotsRules
from tests.profiles import HU

TEXT = ("Az önkormányzat 2025-ben 100 fát ültetett a Bérkocsis utcában, "
        "a munkák elkészültek. ") * 8


def _robots(lines=()):
    rules = RobotsRules("\n".join(lines))
    return lambda host: rules


def _service(evidence, pages, entries=(), robots=(), sleep=lambda _s: None):
    """a corpus over a fake site: `pages` maps a url to what reading it gives"""
    def fetch(url, domains, may=None):
        page = pages.get(url)
        if isinstance(page, Exception):
            raise page
        if callable(page):  # a page that leads to a further request
            return page(may)
        return page
    svc = EvidenceService(evidence, None, HashingProvider(), fetcher=fetch, profile=HU,
                          allowed_domains=("x.hu",))
    corpus = CorpusService(CorpusRepository(evidence.dsn), svc.reader,
                           list_site=lambda host, since=None: iter(entries),
                           robots=_robots(robots), sleep=sleep)
    return corpus, CorpusRepository(evidence.dsn)


def test_listing_is_once_per_url_whatever_its_presentation(evidence):
    entries = [Entry("https://x.hu/a.pdf?ver=1", "document"),
               Entry("https://x.hu/a.pdf?ver=2", "document"),
               Entry("https://x.hu/dontes/1/", "dontesek", date(2025, 1, 1))]
    corpus, repo = _service(evidence, {}, entries)
    assert corpus.list_source("x.hu") == 2
    assert corpus.list_source("x.hu") == 0  # listed already
    assert repo.summary("x.hu") == {"x.hu": {"listed": 2}}
    assert canonical("https://X.hu/a.pdf?ver=1&download=force#p2") == "https://x.hu/a.pdf"


def test_a_build_reads_indexes_and_lists_what_each_page_links(evidence):
    page = FetchedPage("https://x.hu/dontes/1/", "1/2025 határozat", TEXT,
                       documents=("https://x.hu/downloads/1.pdf?download=force",
                                  "https://evil.test/x.pdf", "https://files.x.hu/2.pdf"))
    corpus, repo = _service(evidence, {"https://x.hu/dontes/1/": page},
                            [Entry("https://x.hu/dontes/1/", "dontesek", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert counts["indexed"] == 1 and counts["chunks"] >= 1 and counts["documents listed"] == 1
    # the decision's own pdf now waits to be read, found on the decision's page; another site's
    # document never does, nor a subdomain's (a site of its own, with its own robots.txt)
    queued = repo.next_batch("x.hu", 10)
    assert [(i.url, i.kind, i.found_on) for i in queued] == [
        ("https://x.hu/downloads/1.pdf", "document", "https://x.hu/dontes/1/")]
    assert repo.summary("x.hu") == {"x.hu": {"indexed": 1, "listed": 1}}


def test_robots_txt_failures_and_retries(evidence):
    entries = [Entry("https://x.hu/admin/x", "page", date(2026, 1, 1)),
               Entry("https://x.hu/gone/", "page", date(2026, 1, 1)),
               Entry("https://x.hu/broken/", "page", date(2026, 1, 1))]
    pages = {"https://x.hu/broken/": ValueError("bad pdf")}  # /gone/ reads as nothing
    corpus, repo = _service(evidence, pages, entries, robots=["User-agent: *", "Disallow: /admin/"])
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert (counts["skipped"], counts["failed"], counts["indexed"]) == (1, 2, 0)
    assert repo.summary("x.hu") == {"x.hu": {"failed": 2, "skipped": 1}}
    # failed ones come back, up to three tries; skipped ones never
    assert len(repo.next_batch("x.hu", 10)) == 2
    corpus.build("x.hu", 10)
    corpus.build("x.hu", 10)
    assert repo.next_batch("x.hu", 10) == []


def test_newest_first_taking_turns_across_kinds_and_nothing_before_the_strategy(evidence):
    repo = CorpusRepository(evidence.dsn)
    projects = "varosfejlesztes"
    repo.add([CorpusItem(f"https://x.hu/dontes/{n}/", "x.hu", "dontesek",
                         listed_on=date(2025, 1, n)) for n in range(1, 6)]
             + [CorpusItem("https://x.hu/projekt/1/", "x.hu", projects, listed_on=date(2024, 1, 1)),
                CorpusItem("https://x.hu/regi/", "x.hu", projects, listed_on=date(2019, 1, 1))])
    batch = repo.next_batch("x.hu", 3, since=date(2021, 1, 1))
    # the one project page gets a turn before the fifth-newest decision does, and the 2019 page none
    assert [i.url for i in batch] == ["https://x.hu/dontes/5/", "https://x.hu/projekt/1/",
                                      "https://x.hu/dontes/4/"]


def test_a_build_reads_only_the_kinds_asked_for(evidence):
    page = FetchedPage("https://x.hu/dontes/1/", "1/2025 határozat", TEXT)
    entries = [Entry("https://x.hu/dontes/1/", "dontesek", date(2025, 1, 1)),
               Entry("https://x.hu/munkatars/kiss-anna/", "munkatarsak", date(2025, 1, 1))]
    corpus, repo = _service(evidence, {"https://x.hu/dontes/1/": page}, entries)
    corpus.list_source("x.hu")
    assert corpus.build("x.hu", 10, kinds=["dontesek", "post"])["indexed"] == 1
    # the staff page stays listed, unread
    assert repo.summary("x.hu") == {"x.hu": {"indexed": 1, "listed": 1}}


def test_a_huge_document_is_read_only_up_to_the_cap(evidence):
    page = FetchedPage("https://x.hu/melleklet.pdf", "melléklet", TEXT * 40)
    corpus, repo = _service(evidence, {"https://x.hu/melleklet.pdf": page},
                            [Entry("https://x.hu/melleklet.pdf", "document", date(2025, 1, 1))])
    corpus._max_chars = len(TEXT) * 2
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert counts["indexed"] == 1 and counts["cut short"] == 1


def test_a_page_of_links_is_not_indexed_but_its_documents_are_listed(evidence):
    index = FetchedPage("https://x.hu/honlapterkep/", "Honlaptérkép", TEXT, navigation=True,
                        documents=("https://x.hu/downloads/terv.pdf",))
    corpus, repo = _service(evidence, {index.url: index},
                            [Entry(index.url, "page", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert counts["skipped"] == 1 and counts["indexed"] == 0 and counts["documents listed"] == 1
    assert repo.summary("x.hu") == {"x.hu": {"skipped": 1, "listed": 1}}


def test_a_cover_s_document_is_asked_for_politely(evidence):
    asked, slept = [], []

    def cover(may):
        for shown in ("https://x.hu/private/titok.pdf", "https://files.x.hu/1.pdf",
                      "https://x.hu/downloads/1.pdf"):
            asked.append((shown, may(shown)))
        return FetchedPage("https://x.hu/dontes/1/", "1/2025", TEXT)

    corpus, _ = _service(evidence, {"https://x.hu/dontes/1/": cover},
                         [Entry("https://x.hu/dontes/1/", "dontesek", date(2025, 1, 1))],
                         robots=["User-agent: *", "Disallow: /private/", "Crawl-delay: 3"],
                         sleep=slept.append)
    corpus.list_source("x.hu")
    corpus.build("x.hu", 10)
    # robots.txt holds for the document a page shows, and the crawl delay before asking for it;
    # a subdomain answers to its own robots.txt, so the build doesn't go there
    assert asked == [("https://x.hu/private/titok.pdf", False), ("https://files.x.hu/1.pdf", False),
                     ("https://x.hu/downloads/1.pdf", True)]
    assert slept and min(slept) >= 3 and len(slept) == 2


def test_a_document_the_embedding_server_refuses_fails_alone(evidence):
    corpus, repo = _service(evidence, {
        "https://x.hu/a/": FetchedPage("https://x.hu/a/", "a", TEXT),
        "https://x.hu/b/": FetchedPage("https://x.hu/b/", "b", TEXT)},
        [Entry("https://x.hu/a/", "page", date(2025, 2, 1)),
         Entry("https://x.hu/b/", "page", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    real = corpus._reader.index_page

    def refuse_a(page, warn):
        if page.url.endswith("/a/"):
            raise ValueError("400 from the embedding server")
        return real(page, warn)

    corpus._reader.index_page = refuse_a
    counts = corpus.build("x.hu", 10)
    assert counts["failed"] == 1 and counts["indexed"] == 1
    assert repo.summary("x.hu") == {"x.hu": {"failed": 1, "indexed": 1}}


def test_a_page_with_next_to_no_text_is_not_indexed_but_its_documents_are_listed(evidence):
    stub = FetchedPage("https://x.hu/palyazat/takarito/", "takarító", "Elfogadom a sütiket. " * 5,
                       documents=("https://x.hu/downloads/kiiras.pdf",), html=True)
    # a short pdf is a document, not an empty page: it's indexed
    short_pdf = FetchedPage("https://x.hu/downloads/1.pdf", "1.pdf", "100 fát ültettünk.")
    corpus, _ = _service(evidence, {stub.url: stub, short_pdf.url: short_pdf},
                         [Entry(stub.url, "palyazatok", date(2025, 1, 1)),
                          Entry(short_pdf.url, "document", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert counts["skipped"] == 1 and counts["indexed"] == 1 and counts["documents listed"] == 1


def test_reset_handles_a_read_corpus(evidence):
    from paper_trail.maintenance import reset

    page = FetchedPage("https://x.hu/dontes/1/", "1/2025", TEXT)
    corpus, repo = _service(evidence, {page.url: page},
                            [Entry(page.url, "dontesek", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    assert corpus.build("x.hu", 10)["indexed"] == 1
    # the cache goes, the item waits to be read again
    reset(evidence.dsn, cache=True, everything=False, yes=True)
    assert repo.summary("x.hu") == {"x.hu": {"listed": 1}}
    assert corpus.build("x.hu", 10)["indexed"] == 1
    assert repo.summary("x.hu") == {"x.hu": {"indexed": 1}}
    reset(evidence.dsn, cache=False, everything=True, yes=True)
    assert repo.summary() == {}


def test_a_document_this_deployment_cant_read_is_skipped_with_why_never_retried(evidence):
    url = "https://x.hu/downloads/regi.doc"
    corpus, repo = _service(evidence, {url: UnsupportedFormat("doc: ConversionError: bad")},
                            [Entry(url, "document", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    counts = corpus.build("x.hu", 10)
    assert counts["skipped"] == 1 and counts["failed"] == 0
    assert repo.summary("x.hu") == {"x.hu": {"skipped": 1}}
    assert corpus.build("x.hu", 10)["skipped"] == 0  # not tried again


def test_without_docling_an_office_document_fails_so_it_is_read_once_docling_is_there(evidence):
    url = "https://x.hu/downloads/terv.docx"
    corpus, repo = _service(evidence, {url: DoclingMissing("docx: Docling isn't installed")},
                            [Entry(url, "document", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    assert corpus.build("x.hu", 10)["failed"] == 1
    assert repo.summary("x.hu") == {"x.hu": {"failed": 1}}


def test_a_listed_name_beats_the_file_s_own(evidence):
    url = "https://x.hu/files/00593978.pdf"
    pdf = FetchedPage(url, "00593978.pdf", TEXT)
    corpus, repo = _service(evidence, {url: pdf}, [Entry(
        url, "document", date(2025, 1, 1), "Baubeschluss Fasor (V/0534/2025)")])
    corpus.list_source("x.hu")
    assert corpus.build("x.hu", 10)["indexed"] == 1
    from paper_trail.repositories.index import PostgresPageStore
    assert PostgresPageStore(evidence.dsn).get(url).title == "Baubeschluss Fasor (V/0534/2025)"


def test_a_listed_name_reaches_a_page_whose_text_was_indexed_already(evidence):
    from paper_trail.repositories.index import PostgresPageStore
    url = "https://x.hu/files/00593978.pdf"
    pdf = FetchedPage(url, "00593978.pdf", TEXT)
    corpus, _ = _service(evidence, {url: pdf}, [Entry(url, "document", date(2025, 1, 1))])
    corpus.list_source("x.hu")
    corpus.build("x.hu", 10)  # indexed under the file's name first
    corpus._corpus.retitle_page(url, "Baubeschluss Fasor (V/0534/2025)")
    assert PostgresPageStore(evidence.dsn).get(url).title == "Baubeschluss Fasor (V/0534/2025)"


def test_a_listing_that_fails_part_way_keeps_what_it_listed(evidence):
    import pytest

    def listing(host, since=None):
        yield Entry("https://x.hu/a/", "page", date(2025, 1, 1))
        raise RuntimeError("couldn't read page 2")
    corpus = CorpusService(CorpusRepository(evidence.dsn), None, list_site=listing,
                           robots=_robots(), sleep=lambda _s: None)
    with pytest.raises(RuntimeError, match="page 2"):
        corpus.list_source("x.hu")
    assert CorpusRepository(evidence.dsn).summary("x.hu") == {"x.hu": {"listed": 1}}

