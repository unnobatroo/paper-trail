"""a confirmed source keeps a copy on the Wayback Machine, saved with the worker's login"""

import pytest

from paper_trail import maintenance
from paper_trail.domain.enums import CandidateType, RelationshipType, ReviewStatus
from paper_trail.domain.models import Commitment, EvidenceItem, EvidenceLink
from paper_trail.jobs.postgres import PostgresJobRunner, PostgresWorker
from paper_trail.repositories.evidence import EvidenceRepository
from paper_trail.services.maintenance.merging import merge_duplicates
from paper_trail.services.source_copies import SourceCopier
from paper_trail.sources.archive import (
    ArchiveRefused,
    ArchiveUnavailable,
    CopyUnreadable,
    WaybackArchive,
)
from paper_trail.sources.fetch import Download, FetchedPage

URL = "https://x.hu/fasor/"
QUOTE = "A fasor 200 fája elkészült."
OLD, OLDER, NEW = (f"https://web.archive.org/web/{day}000000/{URL}"
                   for day in ("20260102", "20250101", "20260303"))
ACCEPTED, REJECTED = ReviewStatus.ACCEPTED, ReviewStatus.REJECTED
SUPPORTING, UNRELATED = RelationshipType.SUPPORTING, RelationshipType.UNRELATED


class FakeArchive:
    """existing copies and the text each holds (None: it can't be opened); capture makes NEW"""

    def __init__(self, existing=None, new_text=QUOTE):
        self.texts = {**(existing or {}), NEW: new_text}
        self.existing = list(existing or {})
        self.captured = []

    def find(self, url):
        return self.existing

    def read(self, address):
        if self.texts[address] is None:
            raise CopyUnreadable("can't be opened")
        return FetchedPage(URL, "Fasor", self.texts[address])

    def capture(self, url):
        self.captured.append(url)
        return NEW


@pytest.fixture
def confirm(policy, evidence):
    """a source of a commitment of its own, decided by a reviewer; the link"""
    def add(title="Fák", status=ACCEPTED, relationship=SUPPORTING, quote=QUOTE):
        cid = policy.add_commitment(Commitment(kind=CandidateType.MEASURE, title=title))
        ev = evidence.add_evidence(EvidenceItem(commitment_id=cid, url=URL, title="Fasor",
                                                snippet=quote))
        link = evidence.add_link(EvidenceLink(commitment_id=cid, evidence_id=ev))
        evidence.decide_link(link, status, relationship)
        return evidence.link(link)
    return add


@pytest.fixture
def save(worker_dsn):
    """save the copy of a link's source, as the restricted worker"""
    return lambda link, archive: SourceCopier(EvidenceRepository(worker_dsn), archive).save(
        link.evidence_id)


def test_an_existing_copy_with_the_quote_is_used(evidence, confirm, save):
    link = confirm()
    archive = FakeArchive({OLD: "A fasor tervei.", OLDER: "Hírek. A fasor 200\nfája elkészült."})
    copy = save(link, archive)
    assert (copy.url, copy.captured_at.year, copy.has_quote) == (OLDER, 2025, True)
    assert archive.captured == []
    assert evidence.source_copies([link.evidence_id]) == {link.evidence_id: copy}


def test_a_quote_saved_with_a_page_s_surroundings_is_found_in_its_copy(confirm, save, monkeypatch):
    """passages confirmed before pages were cleaned may hold an icon's name"""
    html = ("<html><body><main><p>A fasor</p><p><i class='material-icons'>event_available</i> "
            f"{QUOTE}</p><p>{'A lakók is segítettek az ültetésben. ' * 9}</p></main></body></html>")
    archive = WaybackArchive()
    monkeypatch.setattr(archive, "find", lambda url: [OLD])
    monkeypatch.setattr(archive, "capture", lambda url: NEW)  # never the real archive.org
    monkeypatch.setattr(archive, "_download", lambda url, when, exact=True: Download(
        url, "text/html", "utf-8", html.encode()))
    for quote in (f"event_available {QUOTE}", QUOTE):
        copy = save(confirm(title=quote, quote=quote), archive)
        assert (copy.url, copy.has_quote) == (OLD, True)


@pytest.mark.parametrize("text", ["A fasor tervei.", None])
def test_copies_that_prove_nothing_lead_to_a_new_one(confirm, save, text):
    archive = FakeArchive({OLD: text})
    copy = save(confirm(), archive)
    assert (copy.url, copy.has_quote, archive.captured) == (NEW, True, [URL])


def test_a_new_copy_without_the_quote_is_stored_as_such_and_tried_again(confirm, save):
    link = confirm()
    assert save(link, FakeArchive(new_text="Az oldal megváltozott.")).has_quote is False
    assert save(link, FakeArchive()).has_quote is True
    # once a copy has the quote there is nothing left to do
    later = FakeArchive()
    assert save(link, later).has_quote is True and later.captured == []


def test_a_page_confirmed_twice_is_captured_once(confirm, save):
    archive = FakeArchive()
    assert save(confirm("Fák"), archive) == save(confirm("Fasorok"), archive)
    assert archive.captured == [URL]


def test_only_a_source_that_proves_something_gets_a_copy(evidence, confirm, save):
    archive = FakeArchive()
    assert save(confirm(status=REJECTED, relationship=None), archive) is None
    unrelated = confirm("Zaj", relationship=UNRELATED)
    assert save(unrelated, archive) is None and archive.captured == []
    # a reviewer who changes their mind gets the copy
    evidence.decide_link(unrelated.id, ACCEPTED, SUPPORTING)
    assert save(unrelated, archive).has_quote is True


@pytest.mark.parametrize(("error", "status"), [
    (ArchiveUnavailable("429"), "queued"), (ArchiveRefused("robots.txt"), "failed")])
def test_the_queue_retries_a_busy_archive_but_not_a_refusal(dsn, worker_dsn, evidence, confirm,
                                                           save, error, status):
    link = confirm()

    class Failing(FakeArchive):
        def capture(self, url):
            raise error

    queue = PostgresJobRunner(dsn)
    job = queue.submit("save_copy", {"evidence_id": link.evidence_id})
    PostgresWorker(worker_dsn, {"save_copy": lambda *_: save(link, Failing())}).run_once()
    assert queue.get(job.id).status == status
    assert evidence.link(link.id).review_status == ACCEPTED
    assert evidence.source_copies([link.evidence_id]) == {}


def test_the_command_queues_confirmed_sources_without_a_copy(dsn, monkeypatch, confirm, save):
    first, second = confirm("Fák"), confirm("Fasorok")
    save(confirm("Parkok"), FakeArchive())
    confirm("Zaj", relationship=UNRELATED)
    confirm("Utak", status=REJECTED, relationship=None)
    monkeypatch.setenv("DATABASE_URL", dsn)
    # one already asked for goes behind the others
    for _ in range(2):
        assert maintenance.main(["save-copies", "--limit", "1"]) == 0
    assert [job.payload["evidence_id"] for job in PostgresJobRunner(dsn).active("save_copy")] == [
        first.evidence_id, second.evidence_id]


@pytest.mark.parametrize(("kept_quote", "kept_copy"), [(QUOTE, True), ("Más idézet.", False)])
def test_merging_keeps_the_copy_when_both_quote_the_same(dsn, evidence, confirm, save,
                                                         kept_quote, kept_copy):
    keeper = confirm(quote=kept_quote)
    save(confirm(), FakeArchive())  # the same title: a repeat, merged into the first
    merge_duplicates(dsn, yes=True)
    assert (keeper.evidence_id in evidence.source_copies([keeper.evidence_id])) is kept_copy
