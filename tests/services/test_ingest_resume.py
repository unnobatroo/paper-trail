"""ingest checkpoints: a crashed job resumes after its last finished page, a lost lease stops it"""

import hashlib
from types import SimpleNamespace

import pytest

from paper_trail.domain.enums import CandidateType
from paper_trail.domain.models import DocumentPage, PolicyCandidate, SourceDocument
from paper_trail.jobs.postgres import PostgresJobRunner, PostgresWorker
from paper_trail.maintenance import reset
from paper_trail.ml.extraction import NoExtractor
from paper_trail.repositories.policy import PolicyRepository
from paper_trail.services.ingestion_service import MAX_PAGE_MISSES, IngestionService

PAGES = [DocumentPage(page_number=n, text=f"Intro. Plant {n}00 trees by 2030.")
         for n in (1, 2, 3, 4)]
PARSER = SimpleNamespace(pages=lambda _: PAGES)


class PageExtractor:
    """one window per page, one candidate quoting it. records which pages it was asked"""

    def __init__(self, name="llm:stub", crash_on=None, on_call=lambda: None):
        self.name = self.miss_key = name
        self.crash_on, self.on_call = crash_on, on_call
        self.calls: list[list[int]] = []

    def extract_windows(self, pages, report=None):
        for p in pages:
            self.calls.append([p.page_number])
            self.on_call()
            if p.page_number == self.crash_on:
                raise RuntimeError("worker killed")
            yield [p], [PolicyCandidate(
                document_id=0, suggested_type=CandidateType.TARGET,
                text=f"Plant {p.page_number}00 trees", normalized_title="Trees",
                source_page=p.page_number, source_excerpt=p.text.split(". ")[1])]


def _ingest(repo, extractor, **kw):
    return IngestionService(repo, extractor, parser=PARSER).ingest(b"pdf", "Strategy", "City",
                                                                   **kw)


def test_crashed_ingest_resumes_after_the_last_finished_page(dsn, worker_dsn, policy):
    worker = PolicyRepository(worker_dsn)  # same grants as the prod worker
    first = PageExtractor(crash_on=3)
    with pytest.raises(RuntimeError, match="worker killed"):
        _ingest(worker, first)
    [doc] = policy.documents()
    assert first.calls == [[1], [2], [3]]
    assert sorted(c.source_page for c in policy.candidates()) == [1, 2]
    assert policy.ingested_pages(doc.id, "llm:stub") == {1, 2}

    retry, progress = PageExtractor(), []
    assert _ingest(worker, retry, on_progress=progress.append) == (doc.id, 2)
    assert retry.calls == [[3], [4]]  # pages 1-2 never go back to the model
    assert progress == ["page 2/4", "page 3/4", "page 4/4"]
    assert sorted(c.source_page for c in policy.candidates()) == [1, 2, 3, 4]

    # a different model hasn't read anything yet
    other = PageExtractor(name="llm:other")
    _ingest(worker, other)
    assert other.calls == [[1], [2], [3], [4]]

    # reset drops generated candidates, so their checkpoints go with them
    reset(dsn, cache=False, everything=False, yes=True)
    assert policy.ingested_pages(doc.id, "llm:stub") == set()


def test_no_llm_records_the_document_and_its_pages(policy):
    doc_id, n = _ingest(policy, NoExtractor())
    assert n == 0 and policy.candidates() == []
    # an llm configured later is another extractor, these don't hide its pages
    assert policy.ingested_pages(doc_id, "none") == {1, 2, 3, 4}


def test_ingest_stops_when_the_job_lease_is_stolen(dsn, policy):
    queue = PostgresJobRunner(dsn)
    job = queue.submit("ingest")
    # the first model call loses the lease, as when a stalled worker gets recovered
    extractor = PageExtractor(on_call=lambda: queue._exec(
        "UPDATE jobs SET lease_token='stolen' WHERE id=:id", id=job.id))

    PostgresWorker(dsn, {"ingest": lambda _payload, progress: _ingest(
        policy, extractor, on_progress=progress)}).run_once()
    [doc] = policy.documents()
    # page 1 committed with its checkpoint, then progress() raised and nothing else ran
    assert extractor.calls == [[1]]
    assert policy.ingested_pages(doc.id, "llm:stub") == {1}
    assert queue.get(job.id).status == "running"  # the new owner's job, untouched


def test_a_slow_page_doesnt_idle_the_other_model_slots(policy):
    """2 in flight: page 3 goes out as soon as page 2 is back, not after slow page 1.
    a batch barrier (pages 1+2, then 3+4) would hold page 3 until page 1 returned"""
    import threading

    from paper_trail.ml.extraction import LLMExtractor
    from tests.profiles import HU
    third_sent = threading.Event()

    def create(messages, **_):
        prompt = messages[0]["content"]
        if "--- page 3 ---" in prompt:
            third_sent.set()
        if "--- page 1 ---" in prompt:
            assert third_sent.wait(5), "page 3 waited for page 1"
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content='{"items": []}'))])
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    _ingest(policy, LLMExtractor(client, "m", HU, window=1, concurrency=2))
    [doc] = policy.documents()
    assert policy.ingested_pages(doc.id, "llm:m") == {1, 2, 3, 4}


def test_pages_without_text_are_not_checkpointed_so_a_later_ocr_can_read_them(policy):
    pages = [PAGES[0], DocumentPage(page_number=2, text="  "), PAGES[2]]
    extractor = PageExtractor()
    doc_id, found = IngestionService(
        policy, extractor, parser=SimpleNamespace(pages=lambda _: pages)).ingest(
        b"pdf", "Strategy", "City")
    assert extractor.calls == [[1], [3]]  # the blank page never reaches the model
    assert policy.ingested_pages(doc_id, "llm:stub") == {1, 3}
    assert found == 2


def test_a_revised_pdf_at_the_same_url_is_read_again_but_the_same_bytes_are_not(policy):
    def ingest(content, extractor):
        return IngestionService(policy, extractor, parser=PARSER).ingest(
            content, "Strategy", "City", url="https://city.example/strategy.pdf")

    first = PageExtractor()
    doc_id, _ = ingest(b"pdf v1", first)
    assert first.calls == [[1], [2], [3], [4]]

    same = PageExtractor()
    assert ingest(b"pdf v1", same)[0] == doc_id
    assert same.calls == []  # nothing changed, nothing to read

    revised = PageExtractor()
    assert ingest(b"pdf v2, pages corrected", revised)[0] == doc_id  # same document row
    assert revised.calls == [[1], [2], [3], [4]]  # but the new bytes need reading
    # the old candidates keep their rows: receipts dedupe, so nothing is stored twice
    assert sorted(c.source_page for c in policy.candidates()) == [1, 2, 3, 4]


def test_checkpoints_from_before_content_versioning_still_count(policy):
    doc_id = policy.add_document(SourceDocument(title="Strategy", publisher="City"))
    policy.add_page_candidates(doc_id, "llm:stub", "", [1, 2], [])  # pre-018 rows: no digest
    extractor = PageExtractor()
    IngestionService(policy, extractor, parser=PARSER).ingest(b"anything", "Strategy", "City")
    assert extractor.calls == [[3], [4]]


class StubbornExtractor(PageExtractor):
    """page 2 never comes back readable: it is left out of every window"""

    def extract_windows(self, pages, report=None):
        yield from super().extract_windows([p for p in pages if p.page_number != 2])
        if any(p.page_number == 2 for p in pages):
            self.calls.append([2])
            self.unread(report)

    def unread(self, report):
        report.answered_unusably(2)


def test_a_page_that_never_reads_is_given_up_on_after_the_cap(policy):
    seen = []
    for _ in range(MAX_PAGE_MISSES + 2):
        extractor = StubbornExtractor()
        _ingest(policy, extractor)
        seen.append([2] in extractor.calls)
    # asked on the first MAX_PAGE_MISSES runs, then left alone
    assert seen == [True] * MAX_PAGE_MISSES + [False] * 2
    [doc] = policy.documents()
    assert policy.ingested_pages(doc.id, "llm:stub") == {1, 3, 4}  # never checkpointed as read
    # a different model starts clean
    other = StubbornExtractor(name="llm:other")
    _ingest(policy, other)
    assert [2] in other.calls


def test_a_server_outage_does_not_count_toward_giving_a_page_up(policy):
    class Flaky(StubbornExtractor):
        def unread(self, report):
            report.request_failed(2)  # its requests failed, that says nothing about the page

    for _ in range(MAX_PAGE_MISSES + 1):
        extractor = Flaky()
        _ingest(policy, extractor)
        assert [2] in extractor.calls  # still asked every run


def test_a_page_that_reads_again_starts_its_count_over(policy):
    for _ in range(MAX_PAGE_MISSES - 1):
        _ingest(policy, StubbornExtractor())
    [doc] = policy.documents()
    digest = hashlib.sha256(b"pdf").hexdigest()
    assert policy.page_misses(doc.id, "llm:stub", digest) == {2: MAX_PAGE_MISSES - 1}
    _ingest(policy, PageExtractor())  # page 2 reads this time
    assert policy.page_misses(doc.id, "llm:stub", digest) == {}


def test_misses_before_a_crash_are_still_counted(policy):
    class Crashy(StubbornExtractor):
        def extract_windows(self, pages, report=None):
            yield from super().extract_windows(pages, report)
            raise RuntimeError("server died")

    with pytest.raises(RuntimeError):
        _ingest(policy, Crashy())
    [doc] = policy.documents()
    assert policy.page_misses(doc.id, "llm:stub", hashlib.sha256(b"pdf").hexdigest()) == {2: 1}


def test_giving_up_is_said_in_the_progress(policy):
    for _ in range(MAX_PAGE_MISSES):
        _ingest(policy, StubbornExtractor())
    progress = []
    _ingest(policy, StubbornExtractor(), on_progress=progress.append)
    assert progress[-1] == "page 4/4, skipped unreadable pages [2]"


def _llm(replies, name="m", window=1):
    """the real extractor, its model call replaced: replies(page number) is the answer, None for
    unusable json, or an exception to raise"""
    from paper_trail.ml.extraction import LLMExtractor
    from tests.profiles import HU
    ex = LLMExtractor(None, name, HU, window=window, concurrency=1)

    def ask(pages):
        out = replies(pages[0].page_number) if len(pages) == 1 else None
        if isinstance(out, Exception):
            raise out
        return out
    ex._ask = ask
    return ex


def test_a_run_cut_short_counts_only_the_pages_answered_unusably(policy):
    import openai

    from paper_trail.ml.asking import _Reply
    def replies(page):  # page 2's answer is unusable, the server is gone by page 3
        if page == 3:
            return openai.APIConnectionError(request=None)
        return None if page == 2 else _Reply(items=[])

    with pytest.raises(openai.APIConnectionError):
        _ingest(policy, _llm(replies))
    [doc] = policy.documents()
    digest = hashlib.sha256(b"pdf").hexdigest()
    # page 3 met an outage and page 4 was never asked: neither says anything about the page
    assert policy.page_misses(doc.id, "llm:m/2048/1", digest) == {2: 1}


def test_a_lost_lease_counts_no_page_it_never_heard_back_on(policy):
    from paper_trail.ml.asking import _Reply

    def lost(msg):
        if msg.startswith("page 1/"):
            raise RuntimeError("job lease lost")

    with pytest.raises(RuntimeError, match="lease"):
        _ingest(policy, _llm(lambda page: _Reply(items=[])), on_progress=lost)
    [doc] = policy.documents()
    assert policy.page_misses(doc.id, "llm:m/2048/1", hashlib.sha256(b"pdf").hexdigest()) == {}


def test_a_prefiltered_extractor_keeps_the_inner_one_s_miss_accounting(policy):
    import openai

    from paper_trail.ml.asking import _Reply
    from paper_trail.ml.prefilter import PrefilteredExtractor
    def replies(page):
        if page == 4:
            return openai.APIConnectionError(request=None)
        return None if page == 2 else _Reply(items=[])

    keep_all = SimpleNamespace(name="pf1", keep=lambda _text: True)
    extractor = PrefilteredExtractor(_llm(replies), keep_all)
    assert extractor.miss_key == "llm:m+pf1/2048/1"
    with pytest.raises(openai.APIConnectionError):
        _ingest(policy, extractor)
    [doc] = policy.documents()
    digest = hashlib.sha256(b"pdf").hexdigest()
    assert policy.page_misses(doc.id, "llm:m+pf1/2048/1", digest) == {2: 1}
    # a later run that reads page 2 clears its count, matched by the name's prefix
    _ingest(policy, PrefilteredExtractor(_llm(lambda _p: _Reply(items=[])), keep_all))
    assert policy.page_misses(doc.id, "llm:m+pf1/2048/1", digest) == {}


def test_each_read_keeps_its_own_report_on_a_shared_extractor():
    """in-process jobs share one extractor: one read's report never sees another's pages"""
    from paper_trail.ml.asking import ReadReport, _Reply
    extractor = _llm(lambda page: None if page == 2 else _Reply(items=[]))
    first, second = ReadReport(), ReadReport()
    list(extractor.extract_windows(PAGES[:2], report=first))
    list(extractor.extract_windows(PAGES[2:], report=second))
    assert first.missed() == {2} and second.missed() == set()


def test_a_page_answered_unusably_counts_even_when_the_next_page_s_request_fails(policy):
    import openai

    from paper_trail.ml.asking import ReadReport
    def replies(page):  # the window's answer is unusable, so pages go one by one
        if page == 2:
            return openai.APIConnectionError(request=None)
        return None  # page 1 (and its halves) unusable

    report = ReadReport()
    with pytest.raises(openai.APIConnectionError):
        list(_llm(replies, window=4).extract_windows(PAGES, report=report))
    assert report.missed() == {1}


def test_pages_without_text_are_named_so_a_lost_scan_is_noticed(policy):
    pages = [PAGES[0], DocumentPage(page_number=2, text=" "), DocumentPage(page_number=3, text="")]
    warnings: list[str] = []
    IngestionService(policy, PageExtractor(), parser=SimpleNamespace(pages=lambda _: pages)).ingest(
        b"pdf", "Strategy", "City", warnings=warnings)
    [warning] = warnings
    assert "pages: 2, 3" in warning


def _reply(page, *items):
    """the model's answer: (title, text) pairs, each quoting the page"""
    from paper_trail.ml.asking import _Item, _Reply
    return _Reply(items=[_Item(type="target", normalized_title=title, text=text, page=page,
                               excerpt=f"Plant {page}00 trees by 2030.") for title, text in items])


@pytest.mark.parametrize("empty", [
    ("", "Plant trees"),
    ("  ", "Plant trees"),
    ("Trees", ""),
    ("Trees", " \n"),
    ("M9.99", ""),  # an invented code comes off the title, and there is no text to use instead
    ("M9.99", " " * 120 + "Plant trees"),  # the title would be the text's first 120 characters
])
def test_an_item_without_a_title_or_text_is_left_out_and_said(policy, empty):
    warnings: list[str] = []
    replies = {2: _reply(2, empty, ("Trees", "Plant 200 trees"), empty), 3: _reply(3, empty)}
    doc_id, n = _ingest(policy, _llm(lambda page: replies.get(page, _reply(page))),
                        warnings=warnings)
    assert n == 1
    assert [(c.normalized_title, c.source_page) for c in policy.candidates()] == [("Trees", 2)]
    assert policy.ingested_pages(doc_id, "llm:m") == {1, 2, 3, 4}  # the pages count as read
    [warning] = warnings
    assert "2 on page 2, 1 on page 3" in warning


def test_an_item_whose_quote_is_not_on_its_page_is_left_out_and_said(policy, caplog):
    def replies(page):
        reply = _reply(page, ("Trees", f"Plant {page}00 trees"))
        if page == 3:
            reply.items[0].excerpt = "Plant 900 trees by 2030."
        return reply
    warnings: list[str] = []
    _, n = _ingest(policy, _llm(replies), warnings=warnings)
    assert n == 3
    [warning] = warnings
    assert "a quote that isn't on the page" in warning and "1 on page 3" in warning
    assert "Plant 900 trees" in caplog.text


def test_nothing_is_said_when_no_item_is_left_out(policy):
    warnings: list[str] = []
    _, n = _ingest(policy, _llm(lambda page: _reply(page, ("Trees", f"Plant {page}00 trees"))),
                   warnings=warnings)
    assert n == 4 and warnings == []
