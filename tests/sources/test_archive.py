"""the Wayback Machine adapter, offline: which copies count, and which failures are worth a retry"""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from requests.utils import get_encoding_from_headers
from savepagenow.exceptions import BlockedByRobots, TooManyRequests, WaybackRuntimeError
from wayback import CdxRecord
from wayback.exceptions import MementoPlaybackError, RateLimitError

from paper_trail.sources import archive
from paper_trail.sources.archive import ArchiveRefused, ArchiveUnavailable, WaybackArchive
from tests.sources.pdfs import make_pdf

URL = "https://x.hu/dontes/1/"
UNDATED = f"https://web.archive.org/web/{URL}"


def _record(when: datetime, digest: str, status: int | None = 200) -> CdxRecord:
    return CdxRecord("hu,x)/dontes/1", when, URL, "text/html", status, digest, 1)


def _day(day: int) -> datetime:
    return datetime(2026, 1, day, tzinfo=UTC)


def _address(day: int) -> str:
    return f"https://web.archive.org/web/202601{day:02}000000/{URL}"


class FakeClient:
    """wayback's client: search gives the records, get_memento the page stored for a url"""

    def __init__(self, records=(), pages=None):
        self.records, self.pages = records, pages or {}

    def search(self, url, limit):
        yield from self.records

    def get_memento(self, url, timestamp, exact):
        if url not in self.pages:
            raise MementoPlaybackError("not here")
        kind, content = self.pages[url]
        headers = {"content-type": kind}
        return SimpleNamespace(url=url, status_code=200, headers=headers, content=content,
                               encoding=get_encoding_from_headers(headers))  # as wayback has it


def _capture_answers(monkeypatch, answer):
    def capture(url, **_options):
        if isinstance(answer, Exception):
            raise answer
        return answer
    monkeypatch.setattr(archive.savepagenow, "capture", capture)


def test_find_gives_the_newest_different_copies_without_error_pages():
    client = FakeClient([_record(_day(1), "a"), _record(_day(2), "b"), _record(_day(3), "b", None),
                         _record(_day(4), "c", 404)])
    assert WaybackArchive(client=client).find(URL) == [_address(3), _address(1)]


def test_a_copy_is_read_with_the_document_its_page_shows():
    cover = b'<title>1/2026</title><iframe src="/files/dontes.pdf"></iframe>'
    client = FakeClient(pages={URL: ("text/html", cover), "https://x.hu/files/dontes.pdf": (
        "application/pdf", make_pdf(["Plant 200 trees by 2030."]))})
    assert "Plant 200 trees" in WaybackArchive(client=client).read(_address(1)).text


def test_a_copy_whose_header_names_no_charset_keeps_its_letters():
    page = ('<head><meta charset="utf-8"><title>Közérthető költségvetés</title></head>'
            f"<article><p>{'Száz új fát ültettek a kerületben. ' * 5}</p></article>").encode()
    copy = WaybackArchive(client=FakeClient(pages={URL: ("text/html", page)})).read(_address(1))
    assert copy.title == "Közérthető költségvetés" and "Száz új fát ültettek" in copy.text


def test_an_answer_without_a_date_counts_only_with_a_new_copy_in_the_index(monkeypatch):
    _capture_answers(monkeypatch, UNDATED)
    now = datetime.now(UTC).replace(microsecond=0)
    old, new = _record(now - timedelta(days=1), "a"), _record(now, "b")
    assert WaybackArchive(client=FakeClient([old, new])).capture(URL) == new.view_url
    with pytest.raises(ArchiveUnavailable):
        WaybackArchive(client=FakeClient([old])).capture(URL)


@pytest.mark.parametrize(("error", "becomes"), [
    (TooManyRequests({}), ArchiveUnavailable),
    (WaybackRuntimeError({"status_code": 503, "content": b"<html>"}), ArchiveUnavailable),
    (WaybackRuntimeError({"status_code": 404, "content": b"<html>"}), ArchiveRefused),
    (BlockedByRobots("blocked by robots.txt"), ArchiveRefused),
])
def test_a_busy_archive_is_worth_a_retry_and_a_blocked_page_is_not(monkeypatch, error, becomes):
    _capture_answers(monkeypatch, error)
    with pytest.raises(becomes):
        WaybackArchive(client=FakeClient()).capture(URL)


def test_a_rate_limited_search_is_worth_a_retry():
    class Limited(FakeClient):
        def search(self, url, limit):
            raise RateLimitError(None, 60)

    with pytest.raises(ArchiveUnavailable):
        WaybackArchive(client=Limited()).find(URL)
