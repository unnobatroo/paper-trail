"""retrieval guarantees, offline

- whole docs get chunked, no silent 60kb truncation
- the panic bound truncates AND warns
- embeddings cached by content hash, no re-embedding on repeat runs
"""

from datetime import date

import pytest

from paper_trail.domain.enums import CandidateType, ReviewStatus, Status
from paper_trail.domain.models import Commitment, OfficialSource, SourceDocument
from paper_trail.ml.embeddings import HashingProvider
from paper_trail.repositories.evidence import EvidenceRepository
from paper_trail.repositories.index import PostgresPageStore
from paper_trail.services.evidence.finding import address
from paper_trail.services.evidence.reading import _CHUNK_OVERLAP, CHUNK_CHARS
from paper_trail.services.evidence.run import Run
from paper_trail.services.evidence_service import EvidenceService
from paper_trail.sources.fetch import FetchedPage
from paper_trail.sources.web_search import SearchHit
from tests.profiles import HU

URL = "https://rev8.hu/utcafasitas/"


class _CountingEmbedder(HashingProvider):
    def __init__(self):
        self.calls = 0

    def embed(self, texts):
        self.calls += len(texts)
        return super().embed(texts)


class _RecordingReranker:
    name = "stub"

    def __init__(self):
        self.seen = []

    def score(self, query, passages):
        self.seen.append(len(passages))
        # reverse order, the rerank has to visibly do something
        return list(range(len(passages)))


class _Search:
    def search(self, query, max_results=5):
        return [SearchHit(url=URL, title="t", snippet="s")]


def _svc(tmp_path, repo: EvidenceRepository, policy, text: str,
         embedder=None, page_date=None, **kw
         ) -> tuple[EvidenceService, Commitment]:
    # the page is already fetched: sits in the page store, the fetcher never runs
    PostgresPageStore(repo.dsn).put(FetchedPage(
        URL, "Utcafásítás", text, date.fromisoformat(page_date) if page_date else None))
    svc = EvidenceService(repo, _Search(),
                          embedder or _CountingEmbedder(), fetcher=lambda u, d=None: None,
                          profile=HU, allowed_domains=("rev8.hu",), **kw)
    cid = policy.add_commitment(
        Commitment(kind=CandidateType.MEASURE, title="Utcafásítás"))
    return svc, policy.commitment(cid)


def test_source_catalogue_comes_from_db(policy, evidence, tmp_path):
    """the source registry is data: rows from the repo drive url collection + the title fallback"""
    evidence.upsert_official_source(OfficialSource(
        url="https://jozsefvaros.hu/registry-doc.pdf?ver=1",
        title="Registry title", publisher="Józsefvárosi Önkormányzat"))
    evidence.upsert_official_source(OfficialSource(
        url="https://jozsefvaros.hu/registry-doc.pdf?ver=1",
        title="Renamed", publisher="Józsefvárosi Önkormányzat"))
    sources = evidence.official_sources()
    assert len(sources) == 1  # upsert on url, not a second row
    assert sources[0].title == "Renamed"

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    sources = svc.finder.sources_for(com)
    urls = svc.finder.find(com, sources, Run())
    assert "https://jozsefvaros.hu/registry-doc.pdf?ver=1" in urls
    # a registry url with a port still allowlists its host
    with_port = OfficialSource(url="https://Data.Example.hu:8443/x.pdf")
    assert "data.example.hu" in svc.finder.allowed_domains([with_port])
    assert sources.title("https://jozsefvaros.hu/registry-doc.pdf?ver=1",
                         "registry-doc.pdf") == "Renamed"
    # ?ver= is the same file, ?id= is another document
    sources.registry = [OfficialSource(url="https://jozsefvaros.hu/report.pdf?id=1", title="One")]
    assert sources.title("https://jozsefvaros.hu/report.pdf?id=1&ver=2", "report.pdf") == "One"
    assert sources.title("https://jozsefvaros.hu/report.pdf?id=2", "report.pdf") == "report.pdf"
    # neither a malformed address nor a twin without a title hides the one that has it
    sources.registry = [OfficialSource(url="http://[x/report.pdf", title="Broken"),
                        OfficialSource(url="https://jozsefvaros.hu/report.pdf#page=2"),
                        OfficialSource(url="https://jozsefvaros.hu/report.pdf", title="Report")]
    assert sources.title("https://jozsefvaros.hu/report.pdf", "report.pdf") == "Report"


def test_full_document_is_chunked(policy, evidence, tmp_path):
    text = "x " * 40_000  # ~80kb, past the old 60kb cutoff
    svc, _ = _svc(tmp_path, evidence, policy, text)
    page = FetchedPage(url=URL, title="t", text=text)
    run = Run()
    svc.reader.index_page(page, run.warn)
    index, embedder = svc.reader._index, svc.reader._embedder
    chunks = [c for c, _ in index.get(page, embedder.model_name, CHUNK_CHARS)]
    stride = CHUNK_CHARS - _CHUNK_OVERLAP
    assert len(chunks) == len(text) // stride + (1 if len(text) % stride else 0)
    # overlapping windows: each chunk still max CHUNK_CHARS, consecutive
    # chunks share a boundary region
    assert all(len(c) <= CHUNK_CHARS for c in chunks)
    assert chunks[0].endswith(chunks[1][:_CHUNK_OVERLAP])
    assert not run.warnings  # nothing truncated, nothing warned


def test_emergency_bound_truncates_and_warns(policy, evidence, tmp_path):
    svc, _ = _svc(tmp_path, evidence, policy, "x " * 40_000,
                  max_doc_chars=1_000)
    page = FetchedPage(url=URL, title="t", text="x " * 40_000)
    first, cached = Run(), Run()
    svc.reader.index_page(page, first.warn)
    assert first.warnings and "safety limit" in first.warnings[0]
    # cached call still warns, the user always has to know
    svc.reader.index_page(page, cached.warn)
    assert cached.warnings


def test_embeddings_cached_by_content(policy, evidence, tmp_path):
    emb = _CountingEmbedder()
    svc, com = _svc(tmp_path, evidence, policy,
                    "fák ültetése a kerületben " * 200, embedder=emb)
    svc.find_evidence(com)
    first = emb.calls
    assert first > 1  # query + chunks
    svc.find_evidence(com)  # chunks cached, only the query re-embeds
    assert emb.calls == first + 1


def test_reranker_sees_bounded_candidates(policy, evidence, tmp_path):
    reranker = _RecordingReranker()
    svc, com = _svc(tmp_path, evidence, policy,
                    "fák és zöldfelületek " * 400,
                    reranker=reranker, candidates=20)
    svc.find_evidence(com)
    assert reranker.seen and max(reranker.seen) <= 20


class _DownReranker:
    name = "down"

    def score(self, query, passages):
        raise ConnectionError("429 from the hosted reranker")


def test_reranker_outage_falls_back_to_retrieval_order(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák és zöldfelületek " * 400,
                    reranker=_DownReranker(), candidates=20)
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings)  # still produces links
    assert any("Reranker failed" in w for w in warnings)


def test_links_unreviewed_and_provenance(policy, evidence, tmp_path):
    svc, com = _svc(
        tmp_path, evidence, policy,
        "A RÉV8 Zrt. 2024-ben 100 fa ültetését tervezi. "
        "A munkák elkészültek. " * 5)
    links = svc.find_evidence(com)
    assert links
    assert all(l.review_status == ReviewStatus.UNREVIEWED for l in links)
    ev = evidence.evidence(links[0].evidence_id)
    assert ev.url == URL and ev.title == "Utcafásítás"
    assert ev.snippet  # the winning chunk, verbatim


def test_pre_strategy_evidence_forced_background(policy, evidence, tmp_path):
    """published before the strategy year: 'completed' talk is about older work, so the
    hint is forced to BACKGROUND and the reasons say why
    """
    svc, com = _svc(
        tmp_path, evidence, policy,
        "A munkálatok elkészültek. " * 50,
        page_date="2019-05-01", baseline_year=2022)
    links = svc.find_evidence(com)
    assert links
    ev = evidence.evidence(links[0].evidence_id)
    assert ev.status_hint == Status.BACKGROUND
    assert ev.status_excerpt is None
    assert any("predates the strategy" in r for r in links[0].reasons)


def test_post_strategy_evidence_keeps_hint(policy, evidence, tmp_path):
    svc, com = _svc(
        tmp_path, evidence, policy,
        "A munkálatok elkészültek. " * 50,
        page_date="2024-05-01", baseline_year=2022)
    links = svc.find_evidence(com)
    assert links
    ev = evidence.evidence(links[0].evidence_id)
    assert ev.status_hint == Status.COMPLETED


def test_no_baseline_keeps_hint(policy, evidence, tmp_path):
    """no baseline year, guard stays off"""
    svc, com = _svc(
        tmp_path, evidence, policy,
        "A munkálatok elkészültek. " * 50,
        page_date="2019-05-01")
    links = svc.find_evidence(com)
    assert links
    ev = evidence.evidence(links[0].evidence_id)
    assert ev.status_hint == Status.COMPLETED


def test_a_passage_the_reranker_finds_irrelevant_is_not_a_match(policy, evidence, tmp_path):
    class _Low:
        name = "stub"

        def score(self, query, passages):
            return [0.05] * len(passages)

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, reranker=_Low())
    assert svc.find_evidence(com) == []


def test_a_relevant_passage_says_how_relevant(policy, evidence, tmp_path):
    class _High:
        name = "stub"

        def score(self, query, passages):
            return [0.9] * len(passages)

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, reranker=_High())
    links = svc.find_evidence(com)
    assert links and "relevance 0.90 by the reranker" in links[0].reasons


def test_the_strategy_under_audit_is_never_its_own_evidence(policy, evidence, tmp_path):
    policy.add_document(SourceDocument(title="Klímastratégia", publisher="JVÖ",
                                       url="https://rev8.hu/utcafasitas/?ver=2"))
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    assert URL not in svc.finder.find(com, svc.finder.sources_for(com), Run())


def test_raw_reranker_scores_are_not_thresholded(policy, evidence, tmp_path):
    class _Raw:
        name = "stub"

        def score(self, query, passages):
            return [-4.2] * len(passages)  # logits: what 0-1 relevance 0.015 would be

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, reranker=_Raw())
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings)  # kept, not silently dropped
    assert any("aren't 0-1 relevance" in w for w in warnings)


def test_a_strategy_is_known_by_its_file_not_by_every_page_of_its_site():
    assert address("https://x.hu/s.pdf?ver=1") == address("https://X.hu/s.pdf?ver=2")
    assert address("https://rev8.hu/?p=10") != address("https://rev8.hu/?p=20")


def test_a_search_that_could_not_look_anywhere_is_not_marked_searched(policy, evidence, tmp_path):
    class _Down:
        def search(self, query, max_results=5):
            raise ConnectionError("no network")

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Down()
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings) == []
    assert policy.commitment(com.id).searched_at is None
    assert any("stays in To search" in w for w in warnings)


def test_a_search_that_looked_and_found_nothing_is_marked_searched(policy, evidence, tmp_path):
    class _Empty:
        def search(self, query, max_results=5):
            return []

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Empty()
    assert svc.find_evidence(com) == []
    assert policy.commitment(com.id).searched_at is not None


class _Finds:
    """a search engine that finds these pages"""

    def __init__(self, *urls):
        self._urls = urls

    def search(self, query, max_results=5):
        return [SearchHit(url=u, title="t", snippet="s") for u in self._urls]


def test_a_site_whose_robots_txt_cannot_be_read_is_a_warning_not_a_failure(
        policy, evidence, tmp_path, monkeypatch):
    from types import SimpleNamespace

    import requests

    from paper_trail.sources.sitemaps import SitemapCrawler

    def unavailable(url, domains):
        raise requests.HTTPError(response=SimpleNamespace(status_code=503))
    monkeypatch.setattr("paper_trail.sources.sitemaps.safe_get", unavailable)
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, crawler=SitemapCrawler())
    warnings: list[str] = []
    svc.find_evidence(com, warnings=warnings)
    assert policy.commitment(com.id).searched_at is not None  # the web search still counts
    assert any("rev8.hu's robots.txt couldn't be read" in w for w in warnings)


def test_found_pages_that_cannot_be_read_are_not_an_answer(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)  # its fetcher reads nothing
    svc.finder._search = _Finds("https://rev8.hu/a.pdf", "https://rev8.hu/b.pdf")
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings) == []
    assert policy.commitment(com.id).searched_at is None
    assert any("2 of the 2 pages" in w for w in warnings)
    assert any("stays in To search" in w for w in warnings)


def test_a_search_that_read_only_some_pages_says_so(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Finds(URL, "https://rev8.hu/b.pdf")
    warnings: list[str] = []
    svc.find_evidence(com, warnings=warnings)
    assert policy.commitment(com.id).searched_at is not None
    assert any("1 of the 2 pages" in w for w in warnings)


def test_registry_pages_that_cannot_be_read_are_not_an_answer(policy, evidence, tmp_path):
    class _Down:
        def search(self, query, max_results=5):
            raise ConnectionError("no network")

    evidence.upsert_official_source(OfficialSource(url="https://rev8.hu/unreadable.pdf", title="t"))
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Down()  # the fetcher reads nothing either
    warnings: list[str] = []
    svc.find_evidence(com, warnings=warnings)
    assert policy.commitment(com.id).searched_at is None
    assert any("stays in To search" in w for w in warnings)


MENU = "Projektek Rólunk Hírlevél Kapcsolat"
CONTENTS = "|---|---|---|\n" + "\n".join(
    f"| {n}. | Utcafásítási program {'.' * 40} | {n + 3} |" for n in range(1, 20))


@pytest.mark.parametrize("text", [MENU, CONTENTS, CONTENTS.replace("|", " ")])
def test_a_passage_with_next_to_no_text_never_reaches_the_ranking(
        policy, evidence, tmp_path, text):
    class _Fooled:
        name = "stub"

        def score(self, query, passages):
            return [0.98] * len(passages)  # what a reranker gave a navigation menu

    svc, com = _svc(tmp_path, evidence, policy, text, reranker=_Fooled())
    assert svc.find_evidence(com) == []


def test_a_table_of_contents_does_not_hide_the_text_after_it(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, CONTENTS + "\n\n" + "A fasort átadtuk. " * 20)
    assert svc.find_evidence(com)


def test_a_sentence_with_dots_in_it_is_no_table_of_contents(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "A fasort 2024-ben átadtuk ..... a lakóknak. " * 20)
    assert svc.find_evidence(com)


class _Records:
    def __init__(self):
        self.asked = []

    def search(self, domain, queries, limit):
        from paper_trail.sources.site_records import RecordSearch
        self.asked.append((domain, tuple(queries)))
        return RecordSearch(hits=[SearchHit(url=f"https://{domain}/dontes/699/",
                                            title="699/2025", snippet="")], asked=1)


def test_site_records_join_the_search_and_front_pages_never_do(policy, evidence, tmp_path):
    evidence.upsert_official_source(OfficialSource(url="https://rev8.hu", title="RÉV8"))
    records = _Records()
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, records=records)
    urls = svc.finder.find(com, svc.finder.sources_for(com), Run())
    assert "https://rev8.hu/dontes/699/" in urls
    # the registry's home page is where to look, not something found
    assert not any(u.rstrip("/") == "https://rev8.hu" for u in urls)
    assert records.asked == [("rev8.hu", ("utcafásí",))]


def test_an_unreachable_record_search_is_a_warning_not_a_failure(policy, evidence, tmp_path):
    import requests

    class _Down:
        def search(self, domain, queries, limit):
            raise requests.ConnectionError("blip")

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, records=_Down())
    run = Run()
    urls = svc.finder.find(com, svc.finder.sources_for(com), run)
    assert URL in urls  # the web search still counts
    assert any("record search couldn't be reached" in w for w in run.warnings)


def test_a_failed_web_search_names_the_site_it_left_unsearched(policy, evidence, tmp_path):
    from paper_trail.sources.web_search import SearchUnavailable

    class _Dead:
        def search(self, query, max_results=5):
            raise SearchUnavailable("no engine answered: google")

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Dead()
    run = Run()
    svc.finder.find(com, svc.finder.sources_for(com), run)
    assert not run.answered  # nothing was searched: the commitment stays in To search
    assert any("web search of rev8.hu failed" in w and "google" in w for w in run.warnings)


def test_a_failed_search_s_warning_never_carries_the_server_s_address(policy, evidence,
                                                                     tmp_path):
    import requests

    class _Leaky:
        def search(self, query, max_results=5):
            response = requests.Response()
            response.status_code = 503
            raise requests.HTTPError(
                "503 for url: http://admin:hunter2@searx.local/search?q=x", response=response)

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Leaky()
    run = Run()
    svc.finder.find(com, svc.finder.sources_for(com), run)
    [warning] = [w for w in run.warnings if "web search" in w]
    assert "HTTPError 503" in warning and "hunter2" not in warning and "searx" not in warning


def test_a_site_without_the_record_api_does_not_count_as_searched(policy, evidence, tmp_path):
    from paper_trail.sources.site_records import RecordSearch

    class _Down:
        def search(self, query, max_results=5):
            raise ConnectionError("no network")

    class _NoApi:
        def search(self, domain, queries, limit):
            return RecordSearch()  # asked nothing

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, records=_NoApi())
    svc.finder._search = _Down()
    warnings: list[str] = []
    svc.find_evidence(com, warnings=warnings)
    assert policy.commitment(com.id).searched_at is None


class _Judge:
    def __init__(self, same, fail=False, checkable=0.9):
        self.same, self.fail, self._checkable, self.asked = same, fail, checkable, 0

    def checkable(self, title, quote):
        from paper_trail.ml.judge import JudgeUnavailable
        self.asked += 1
        self.quote = quote
        if self.fail:
            raise JudgeUnavailable("503")
        return self._checkable

    def judge(self, title, quote, sources):
        from paper_trail.ml.judge import Judgement, JudgeUnavailable
        if self.fail:
            raise JudgeUnavailable("503")
        return [Judgement({"same_subject": self.same, "reports_done": 0.9,
                           "decided": 0.1, "only_plan": 0.1}) for _ in sources]


def test_the_judge_decides_the_relationship_and_says_why(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=_Judge(0.9))
    (link,) = svc.find_evidence(com)
    assert link.suggested_relationship == "direct_implementation"
    assert any(r.startswith("Jev: same project 0.90") for r in link.reasons)


def test_a_passage_the_judge_finds_unrelated_is_not_a_match(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=_Judge(0.05))
    assert svc.find_evidence(com) == []


def test_without_the_judge_the_rules_decide_and_the_search_says_so(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=_Judge(0.9, fail=True))
    warnings: list[str] = []
    (link,) = svc.find_evidence(com, warnings=warnings)
    assert not any(r.startswith("Jev:") for r in link.reasons)
    assert any("judge couldn't be asked" in w for w in warnings)


def test_the_sites_corpus_answers_when_the_web_finds_nothing(policy, evidence, tmp_path):
    from paper_trail.repositories.corpus import CorpusItem, CorpusRepository

    class _Empty:
        def search(self, query, max_results=5):
            return []

    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200)
    svc.finder._search = _Empty()
    read = FetchedPage("https://projekt.rev8.hu/fasor/", "Fasor a Népszínház utcában",
                       "Utcafásítás: 40 fát ültettünk a Népszínház utcában. " * 10)
    PostgresPageStore(evidence.dsn).put(read)
    svc.reader.index_page(read, lambda _m: None)
    corpus = CorpusRepository(evidence.dsn)
    corpus.add([CorpusItem(url=read.url, host="projekt.rev8.hu")])
    (item,) = corpus.next_batch("projekt.rev8.hu", 1)
    corpus.indexed(item.id, read.url, read.title)

    links = svc.find_evidence(com)
    assert read.url in {evidence.evidence(link.evidence_id).url for link in links}
    assert policy.commitment(com.id).searched_at is not None


def test_a_commitment_jev_reads_as_a_goal_is_not_searched(policy, evidence, tmp_path):
    judge = _Judge(0.9, checkable=0.1)
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=judge)
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings) == []
    assert any("wasn't searched" in w for w in warnings)
    stored = policy.commitment(com.id)
    assert stored.checkable == pytest.approx(0.1) and stored.searched_at is None
    svc.find_evidence(stored)
    assert judge.asked == 1  # asked once, kept with the commitment


def test_a_checkable_or_unknown_commitment_is_searched(policy, evidence, tmp_path):
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=_Judge(0.9, checkable=0.5))
    assert svc.find_evidence(com)  # not sure is searched
    assert policy.commitment(com.id).checkable == pytest.approx(0.5)
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=_Judge(0.9, fail=True))
    warnings: list[str] = []
    assert svc.find_evidence(com, warnings=warnings)  # can't ask: searched anyway
    assert policy.commitment(com.id).checkable is None
    assert any("searched anyway" in w for w in warnings)


def test_jev_reads_the_strategys_own_words_not_the_extractors_summary(policy, evidence, tmp_path):
    from paper_trail.domain.models import PolicyCandidate

    judge = _Judge(0.9, checkable=0.1)
    svc, _ = _svc(tmp_path, evidence, policy, "fák " * 200, judge=judge)
    doc = policy.add_document(SourceDocument(title="Klímastratégia", publisher="JK"))
    cand = policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.OBJECTIVE, text="A1.2. Közös zöld-értékünk",
        normalized_title="A1.2. Közös zöld-értékünk", source_page=40,
        source_excerpt="A1.2. Közös zöld - értékünk"))
    cid = policy.add_commitment(Commitment(
        candidate_id=cand, kind=CandidateType.OBJECTIVE, title="A1.2. Közös zöld-értékünk",
        summary="A közösségi zöldérték kialakítása a kerületi környezetben."))
    svc.find_evidence(policy.commitment(cid))
    assert judge.quote == "A1.2. Közös zöld - értékünk"


def test_the_corpus_and_the_fetched_pages_share_one_bounded_list(policy, evidence, tmp_path):
    from paper_trail.repositories.corpus import CorpusItem, CorpusRepository

    reranker = _RecordingReranker()
    svc, com = _svc(tmp_path, evidence, policy, "fák és zöldfelületek " * 400,
                    reranker=reranker, candidates=6)
    corpus = CorpusRepository(evidence.dsn)
    for n in range(4):
        read = FetchedPage(f"https://rev8.hu/fak-{n}/", f"Fák {n}", "fák és zöldfelületek " * 400)
        PostgresPageStore(evidence.dsn).put(read)
        svc.reader.index_page(read, lambda _m: None)
        corpus.add([CorpusItem(url=read.url, host="rev8.hu")])
    for item in corpus.next_batch("rev8.hu", 10):
        corpus.indexed(item.id, item.url, "t")
    svc.find_evidence(com)
    # both lists are full on their own, the reranker still reads at most the budget
    assert reranker.seen and max(reranker.seen) == 6


REPORT = "https://rev8.hu/beszamolo-2025.pdf"


class _ReportJudge(_Judge):
    """a yes for the passages with this word, and it counts what it was asked about"""

    def __init__(self, word, fail_after=None):
        super().__init__(0.9)
        self.word, self.fail_after, self.batches = word, fail_after, []

    def judge(self, title, quote, sources):
        from paper_trail.ml.judge import Judgement, JudgeUnavailable
        if self.fail_after is not None and len(self.batches) >= self.fail_after:
            raise JudgeUnavailable("503")
        self.batches.append([s.passage for s in sources])
        return [Judgement({"same_subject": 0.9 if self.word in s.passage else 0.5,
                           "reports_done": 0.9 if "átadtuk" in s.passage else 0.2,
                           "decided": 0.1, "only_plan": 0.1}) for s in sources]


def _with_report(tmp_path, evidence, policy, judge):
    """a report of about thirty passages: the promise is planned in one, done in a later one"""
    filler = [f"## {n}. fejezet\n\n" + "Utcafásítás és zöldfelületek általában. " * 50
              for n in range(30)]
    filler[20] = "## Fasor\n\n" + "A Népszínház utcai fasor terve készül. " * 40
    filler[25] = "## Fasor\n\n" + "A Népszínház utcai fasort átadtuk. " * 40
    svc, com = _svc(tmp_path, evidence, policy, "fák " * 200, judge=judge)
    PostgresPageStore(evidence.dsn).put(FetchedPage(REPORT, "Beszámoló", "\n\n".join(filler)))
    evidence.upsert_official_source(OfficialSource(url=REPORT, progress_report=True))
    return svc, com


def test_a_progress_report_is_read_in_full_and_its_best_passage_kept(
        policy, evidence, tmp_path):
    judge = _ReportJudge("Népszínház")
    svc, com = _with_report(tmp_path, evidence, policy, judge)
    (link,) = [x for x in svc.find_evidence(com)
               if evidence.evidence(x.evidence_id).url == REPORT]
    assert "átadtuk" in evidence.evidence(link.evidence_id).snippet
    assert sum(map(len, judge.batches)) >= 30 and max(map(len, judge.batches)) <= 5


@pytest.mark.parametrize("registered, shown", [("Beszámoló 2025", "Beszámoló 2025"),
                                               ("", "beszamolo-2025.pdf")])
def test_a_source_named_after_its_file_gets_the_registry_s_title(
        registered, shown, policy, evidence, tmp_path):
    svc, com = _with_report(tmp_path, evidence, policy, _ReportJudge("Népszínház"))
    page = PostgresPageStore(evidence.dsn).get(REPORT)
    PostgresPageStore(evidence.dsn).put(FetchedPage(REPORT, "beszamolo-2025.pdf", page.text))
    evidence.upsert_official_source(OfficialSource(url=REPORT, title=registered))
    (item,) = [e for x in svc.find_evidence(com)
               if (e := evidence.evidence(x.evidence_id)).url == REPORT]
    assert item.title == shown


def test_a_source_is_marked_as_a_progress_report_and_stays_one(evidence, monkeypatch):
    from typer.testing import CliRunner

    from paper_trail.maintenance import app

    monkeypatch.setenv("DATABASE_URL", evidence.dsn)
    add = ["source", "add", REPORT, "--publisher", "Rév8"]
    assert "(progress report)" not in CliRunner().invoke(app, add).output
    assert "(progress report)" in CliRunner().invoke(app, [*add, "--progress-report"]).output
    CliRunner().invoke(app, [*add, "--title", "Beszámoló"])  # as when it's found again
    (source,) = evidence.official_sources()
    assert source.progress_report and source.title == "Beszámoló"


def test_a_report_that_says_nothing_about_the_commitment_is_not_a_match(
        policy, evidence, tmp_path):
    svc, com = _with_report(tmp_path, evidence, policy, _ReportJudge("metró"))
    assert REPORT not in {evidence.evidence(x.evidence_id).url for x in svc.find_evidence(com)}


def test_when_the_judge_fails_midway_the_search_s_own_passages_stand(
        policy, evidence, tmp_path):
    judge = _ReportJudge("Népszínház", fail_after=2)
    svc, com = _with_report(tmp_path, evidence, policy, judge)
    warnings: list[str] = []
    links = svc.find_evidence(com, warnings=warnings)
    assert REPORT in {evidence.evidence(x.evidence_id).url for x in links}
    assert any("judge couldn't be asked" in w for w in warnings)
    # not "nothing found": the promise waits to be searched again
    assert any("weren't checked in full" in w for w in warnings)
    assert policy.commitment(com.id).searched_at is None


def test_a_report_that_is_also_a_strategy_is_no_evidence_of_itself(policy, evidence, tmp_path):
    svc, com = _with_report(tmp_path, evidence, policy, _ReportJudge("Népszínház"))
    policy.add_document(SourceDocument(title="S", publisher="P", url=REPORT))
    assert REPORT not in {evidence.evidence(x.evidence_id).url for x in svc.find_evidence(com)}


def test_a_report_is_found_whatever_page_its_address_points_at(policy, evidence, tmp_path):
    svc, com = _with_report(tmp_path, evidence, policy, _ReportJudge("Népszínház"))
    for url in (f"{REPORT}#page=17", "https://rev8.hu/gone.pdf"):
        evidence.upsert_official_source(OfficialSource(url=url, progress_report=True))
    run = Run()
    reports = svc.reports.reports(svc.finder.sources_for(com), run)
    assert [page.url for page in reports] == [REPORT]
    assert run.warnings == ["The council's progress report https://rev8.hu/gone.pdf "
                            "couldn't be read, "
                            "so it wasn't checked."]


def test_a_report_a_person_decided_on_is_not_paid_for_again(
        policy, evidence, tmp_path, monkeypatch):
    judge = _ReportJudge("Népszínház")
    svc, com = _with_report(tmp_path, evidence, policy, judge)
    monkeypatch.setattr(evidence, "reviewed_evidence_id", lambda _c, _url: 1)
    svc.find_evidence(com)
    assert judge.batches == []


def test_the_report_check_stops_at_its_limit_and_says_so(policy, evidence, tmp_path, monkeypatch):
    monkeypatch.setattr("paper_trail.services.evidence.reports.MAX_PASSAGES", 10)
    judge = _ReportJudge("Népszínház")
    svc, com = _with_report(tmp_path, evidence, policy, judge)
    warnings: list[str] = []
    svc.find_evidence(com, warnings=warnings)
    assert [len(b) for b in judge.batches][:2] == [5, 5] and len(judge.batches) <= 3
    assert any("only the 10 closest" in w for w in warnings)


def test_the_search_s_passage_stands_when_the_check_never_got_to_it(
        policy, evidence, tmp_path, monkeypatch):
    svc, com = _with_report(tmp_path, evidence, policy, _ReportJudge("metró"))
    sources = svc.finder.sources_for(com)
    [report] = svc.reports.reports(sources, Run())
    svc.reader.index_page(report, lambda _m: None)
    found, *_, last = svc.reports.passages(com, [report], Run())
    assert svc._check_reports(com, [found, last], sources, Run()) == ([], [])  # both were read
    monkeypatch.setattr("paper_trail.services.evidence.reports.MAX_PASSAGES", 5)
    assert svc._check_reports(com, [found, last], sources, Run()) == ([], [last])


def test_without_a_judge_a_progress_report_is_searched_like_any_page(
        policy, evidence, tmp_path):
    svc, com = _with_report(tmp_path, evidence, policy, None)
    links = svc.find_evidence(com)
    assert sum(evidence.evidence(x.evidence_id).url == REPORT for x in links) == 1
