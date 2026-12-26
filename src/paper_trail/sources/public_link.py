"""read the page behind a link that a stranger sent, once

fetch.py reads the sites we know. nobody vouches for this address, so it may lead to any public
website and never into a private network: requests-hardened connects to the very address it has
checked, at every redirect, so a name can't answer differently the second time
"""

from __future__ import annotations

import re
import threading
import time
from collections.abc import Callable, Collection
from concurrent.futures import Future
from urllib.parse import urlsplit

import requests
import urllib3
from requests_hardened.ip_filter import InvalidIPAddress
from requests_hardened.ip_filter_adapter import IPFilterAdapter

from .fetch import HEADERS, MAX_BYTES, MIN_PAGE_CHARS, Download, FetchedPage, is_pdf, read, received
from .office import DoclingMissing, UnsupportedFormat, office_format
from .web_search import address, full_address

# for all of it: every redirect, the download and reading the text. a reviewer is waiting, and the
# public site's server stops after 30
READ_SECONDS = 20
# for a silent server: connecting, and each wait for more
_TIMEOUT = 8
_MAX_REDIRECTS = 5
_WEB_PORTS = (None, 80, 443)
_PAGE_MARKER = re.compile(r"<!-- page \d+ -->")
_UNREACHABLE = (requests.RequestException, urllib3.exceptions.HTTPError, ValueError)


class LinkUnreadable(Exception):
    """why, in words for the reviewer"""


def read_link(url: str, never_shown: Collection[str] = ()) -> FetchedPage:
    """the page, under the address it was finally found at. LinkUnreadable when there is none.
    a document it shows is read with it, unless its address is in `never_shown`"""
    try:
        return _within(READ_SECONDS, lambda until: _read(url, until, never_shown))
    except InvalidIPAddress as exc:
        raise LinkUnreadable("This link doesn't lead to a public website.") from exc
    except (TimeoutError, requests.Timeout, urllib3.exceptions.TimeoutError) as exc:
        raise LinkUnreadable("The page takes too long to load or to read.") from exc
    except _UNREACHABLE as exc:
        raise LinkUnreadable("The site can't be reached.") from exc


def _within[T](seconds: float, work: Callable[[float], T]) -> T:
    """what `work` gives, or TimeoutError. it is told when its time is up.
    shortcut: python can't stop a thread, so reading a huge pdf goes on unseen after that. move it
    to a process of its own if that ever keeps a server busy"""
    answer: Future[T] = Future()

    def run() -> None:
        try:
            answer.set_result(work(time.monotonic() + seconds))
        except BaseException as exc:
            answer.set_exception(exc)

    threading.Thread(target=run, daemon=True).start()
    return answer.result(timeout=seconds)


def has_words(text: str) -> bool:
    """False for a pdf page that is blank or only a picture: it has its page marker and no more"""
    return bool(_PAGE_MARKER.sub("", text).strip())


def _read(url: str, until: float, never_shown: Collection[str]) -> FetchedPage:
    def shown(document: str) -> Download | None:
        """the document a short page shows. the page counts without it"""
        try:
            got = _download(document, until)
        except (LinkUnreadable, *_UNREACHABLE):
            return None
        return None if {address(document), address(got.url)} & set(never_shown) else got

    got = _download(url, until)
    found_at = got.url.split("#", 1)[0]
    pdf = is_pdf(got.url, got.content_type, got.content)
    kind = got.content_type.split(";", 1)[0].strip().lower()
    if not (pdf or office_format(got.url, got.content_type)
            or kind in ("", "text/html", "application/xhtml+xml")):
        raise LinkUnreadable("This is not a page or a document we can read.")
    try:
        page = read(found_at, got, None, shown)
    except (UnsupportedFormat, DoclingMissing) as exc:
        raise LinkUnreadable("Word, Excel and similar files can't be read here. "
                             "A PDF or a web page can.") from exc
    if pdf and page is None:
        raise LinkUnreadable("This PDF is damaged or protected, so it can't be read.")
    if page is None or (page.html and len(page.text.strip()) < MIN_PAGE_CHARS):
        raise LinkUnreadable("There is hardly any text on this page. It may need JavaScript, "
                             "which isn't run here.")
    if not has_words(page.text):
        raise LinkUnreadable("This PDF is a scan: pictures of pages, without text to quote.")
    return page


def _download(url: str, until: float) -> Download:
    with _open(url, until) as response:
        if response.status_code != 200:
            raise LinkUnreadable(f"The site answered with an error ({response.status_code}).")
        content = bytearray()
        # read1 gives what has arrived, so a site that sends a byte at a time runs out of time too
        while chunk := response.raw.read1(64 * 1024, decode_content=True):
            content += chunk
            if len(content) > MAX_BYTES:
                raise LinkUnreadable(f"The file is larger than {MAX_BYTES // 1024 ** 2} MB.")
            _check(until)
        return received(response, bytes(content))


def _open(url: str, until: float) -> requests.Response:
    """the answer after any redirects. followed here, because requests would first read a
    redirect's whole body, however long. straight through the adapter, so that no proxy or
    password from the environment is used"""
    for _ in range(_MAX_REDIRECTS + 1):
        _check(until)
        parts = urlsplit(url)
        if (parts.scheme not in ("http", "https") or parts.port not in _WEB_PORTS
                or parts.username or parts.password):
            raise LinkUnreadable("This link doesn't lead to a public website.")
        adapter = IPFilterAdapter(is_https_proto=parts.scheme == "https")
        headers = {**requests.utils.default_headers(), **HEADERS}
        response = adapter.send(requests.Request("GET", url, headers=headers).prepare(),
                                stream=True, timeout=_TIMEOUT)
        target = requests.Session().get_redirect_target(response)
        if target is None:
            return response
        response.close()
        url = full_address(url, target) or ""
    raise LinkUnreadable("The link redirects too many times.")


def _check(until: float) -> None:
    if time.monotonic() > until:
        raise TimeoutError
