"""a council information system's papers through OParl, the open standard German councils'
systems (SessionNet, ALLRIS, …) expose: https://oparl.org/spezifikation/

a council's decisions, proposals and reports are papers; their files (the decision itself, its
annexes) are what the corpus reads. a sitemap rarely lists them, the OParl api lists every one,
with its name and date. a host is listed this way when https://<host>/system answers as OParl
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable, Collection, Iterator
from datetime import date
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from .sitemaps import Entry
from .sitemaps import _read as _read_bytes
from .web_search import host_of

Read = Callable[[str, Collection[str]], bytes | None]
# the most pages of papers one listing walks, a guard against a server that pages forever:
# 25 a page, 4,000 pages is 100,000 papers. the date floor is what bounds a real listing
MAX_PAGES = 4000


class OparlReadError(RuntimeError):
    """a read failed once the host was known to be OParl: the listing isn't complete"""


class ListingIncomplete(RuntimeError):
    """the listing stopped at its page limit with more pages left"""


def _json(url: str, host: str, read: Read) -> dict | None:
    content = read(url, {host})
    if not content:
        return None
    try:
        data = json.loads(content)
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def system(host: str, read: Read = _read_bytes) -> dict | None:
    """the host's OParl system object, None when it isn't an OParl endpoint"""
    found = _json(f"https://{host}/system", host, read)
    if found and "schema.oparl.org" in str(found.get("type", "")) and found.get("body"):
        return found
    return None


def _date(paper: dict) -> date | None:
    for value in (paper.get("date"), paper.get("created")):
        try:
            return date.fromisoformat(str(value)[:10])
        except ValueError:
            continue
    return None


def _entries(paper: dict, host: str) -> Iterator[Entry]:
    """a paper's files, each under the paper's name: "00593978.pdf" tells a reader nothing"""
    name = " ".join(str(paper.get("name") or "").split())
    ref = str(paper.get("reference") or "").strip()
    title = f"{name} ({ref})" if name and ref else name or ref
    when = _date(paper)
    main = paper.get("mainFile")
    files = [main] if isinstance(main, dict) else []
    files += [f for f in paper.get("auxiliaryFile") or [] if isinstance(f, dict)]
    for n, file in enumerate(files):
        url = file.get("accessUrl") or file.get("downloadUrl") or ""
        # this host's own files only: another host has its own robots.txt
        if host_of(url) != host.lower():
            continue
        label = " ".join(str(file.get("name") or "").split())
        named = title if n == 0 and main else (f"{title} – {label}" if label else title)
        yield Entry(url, "document", when, named)


def _since(url: str, since: date) -> str:
    """the list url, asking only for objects created since the day: OParl wants a full
    date-time with its offset, and the url may carry a query of its own"""
    parts = urlsplit(url)
    query = [*parse_qsl(parts.query), ("created_since", f"{since.isoformat()}T00:00:00+00:00")]
    return urlunsplit(parts._replace(query=urlencode(query)))


def _pages(url: str, host: str, read: Read, sleep: Callable[[float], None],
           pause: float) -> Iterator[dict]:
    """every page of an OParl list, following links.next. a failed read raises: a listing cut
    short mustn't look finished. so does the page limit, with more pages left"""
    for n in range(MAX_PAGES):
        if n:
            sleep(pause)  # one listing is hundreds of requests: politely
        page = _json(url, host, read)
        if page is None:
            raise OparlReadError(f"couldn't read {url}")
        yield page
        following = (page.get("links") or {}).get("next")
        if not following:
            return
        url = following
    raise ListingIncomplete(f"stopped after {MAX_PAGES} pages of an OParl list; next: {url}")


def list_papers(host: str, since: date | None = None, read: Read = _read_bytes,
                sleep: Callable[[float], None] = time.sleep, pause: float = 1.0
                ) -> Iterator[Entry]:
    """every file of every paper the host's bodies list, created since `since` if given.
    raises OparlReadError or ListingIncomplete when the listing couldn't be finished"""
    found = system(host, read)
    if found is None:
        return
    bodies = [b for page in _pages(found["body"], host, read, sleep, pause)
              for b in page.get("data", []) if isinstance(b, dict)]
    for body in bodies:
        url = body.get("paper")
        if not url:
            continue
        if since is not None:
            url = _since(url, since)
        for page in _pages(url, host, read, sleep, pause):
            for paper in page.get("data", []):
                if isinstance(paper, dict) and not paper.get("deleted"):
                    yield from _entries(paper, host)
