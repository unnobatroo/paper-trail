"""copies of pages on the Wayback Machine: find them, read them, ask for a new one

a copy is known by its dated address, web.archive.org/web/<14 digits>/<url>. an address without
the date leads to whatever copy is the latest, so it proves nothing
"""

from __future__ import annotations

import os
import re
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from itertools import islice

import savepagenow
from savepagenow.exceptions import (
    BadGateway,
    TooManyRequests,
    UnknownError,
    WaybackRuntimeError,
)
from wayback import WaybackClient, WaybackSession
from wayback.exceptions import (
    BlockedByRobotsError,
    BlockedSiteError,
    MementoPlaybackError,
    WaybackException,
)

from . import fetch
from .office import DoclingMissing, UnsupportedFormat

_USER_AGENT = "municipal-evidence-research/0.1"
_DATED = re.compile(r"/web/(\d{14})/(.+)")
# how many different copies are worth reading: the newest are the likeliest to hold the quote
_NEWEST = 3
# captures to look through for those. many are the same page again
_LISTED = 20
# asked for a page it saved within the hour, archive.org gives that copy instead of a new one
_JUST_MADE = timedelta(hours=1)


class ArchiveUnavailable(ConnectionError):
    """archive.org is busy or down. a ConnectionError, so the job queue tries again later"""


class CopyUnreadable(ArchiveUnavailable):
    """this copy can't be opened. a new one sometimes can a moment later"""


class ArchiveRefused(Exception):
    """this page can't be archived, and asking again won't change that"""


def _dated(address: str) -> re.Match[str]:
    """when a copy was made and of which url, from its address"""
    found = _DATED.search(address)
    if found is None:
        raise ValueError(f"not the address of a copy: {address}")
    return found


def captured_at(address: str) -> datetime:
    return datetime.strptime(_dated(address)[1], "%Y%m%d%H%M%S").replace(tzinfo=UTC)


class WaybackArchive:
    def __init__(self, parser=None, client: WaybackClient | None = None):
        self._parser = parser
        # few retries here: the job queue waits longer between its own
        self._client = client or WaybackClient(WaybackSession(retries=2, user_agent=_USER_AGENT))

    def find(self, url: str) -> list[str]:
        """the addresses of the newest different copies, newest first. error pages don't count"""
        with _wayback_errors():
            # a negative limit is the newest ones. islice, or it goes on through the whole history
            found = list(islice(self._client.search(url, limit=-_LISTED), _LISTED))
        newest: dict[str, str] = {}
        for record in sorted(found, key=lambda r: r.timestamp, reverse=True):
            if record.statuscode in (200, None):  # None: the same page as an earlier copy
                newest.setdefault(record.digest, record.view_url)
        return list(newest.values())[:_NEWEST]

    def read(self, address: str) -> fetch.FetchedPage | None:
        """a copy's text, read from the bytes the site sent then. None if it has no text"""
        url, when = _dated(address)[2], captured_at(address)

        def shown(document: str) -> fetch.Download | None:
            # the document was saved along with its page, or a little later
            try:
                return self._download(document, when, exact=False)
            except (CopyUnreadable, ArchiveRefused):
                return None

        try:
            return fetch.read(url, self._download(url, when), self._parser, shown)
        except (UnsupportedFormat, DoclingMissing):
            return None

    def _download(self, url: str, when: datetime, exact: bool = True) -> fetch.Download:
        with _wayback_errors():
            copy = self._client.get_memento(url, timestamp=when, exact=exact)
            if copy.status_code != 200:
                raise ArchiveRefused(f"the copy is of an error page ({copy.status_code})")
            return fetch.Download(copy.url, copy.headers.get("content-type", ""), copy.encoding,
                                  copy.content)

    def capture(self, url: str) -> str:
        """the address of a copy made now, or in the last minutes if there is one"""
        # archive.org allows more with an account's keys; without them it works too
        keys = all(os.environ.get(f"SAVEPAGENOW_{k}_KEY") for k in ("ACCESS", "SECRET"))
        try:
            address = savepagenow.capture(url, user_agent=_USER_AGENT, accept_cache=True,
                                          authenticate=keys)
        except (TooManyRequests, BadGateway, UnknownError) as exc:
            raise ArchiveUnavailable(f"archive.org is busy ({type(exc).__name__})") from exc
        except WaybackRuntimeError as exc:
            raise _capture_error(exc) from exc
        if _DATED.search(address):
            return address
        # it often saves the page and answers without the date: then the index has the copy
        for copy in self.find(url)[:1]:
            if datetime.now(UTC) - captured_at(copy) < _JUST_MADE:
                return copy
        raise ArchiveUnavailable("archive.org didn't say where the new copy is")


def _capture_error(exc: WaybackRuntimeError) -> Exception:
    # an answer savepagenow doesn't know comes as a dict, with the whole page in it
    details = exc.args[0] if exc.args else ""
    if not isinstance(details, dict):
        # a string is archive.org's own reason. a 403 comes with its headers: the name says enough
        reason = details if isinstance(details, str) else type(exc).__name__
        return ArchiveRefused(f"archive.org can't save this page ({reason})")
    status = details["status_code"]
    if status >= 500:
        return ArchiveUnavailable(f"archive.org answered {status}")
    return ArchiveRefused(f"archive.org made no copy of this page (it answered {status})")


@contextmanager
def _wayback_errors() -> Generator[None]:
    """the wayback library's errors, as the ones above"""
    try:
        yield
    except (BlockedByRobotsError, BlockedSiteError) as exc:
        raise ArchiveRefused(f"the Wayback Machine may not show this page ({exc})") from exc
    except MementoPlaybackError as exc:
        raise CopyUnreadable(str(exc)) from exc
    except WaybackException as exc:
        raise ArchiveUnavailable(str(exc)) from exc
