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
from urllib.parse import urlencode, urlsplit

from .sitemaps import Entry
from .sitemaps import _read as _read_bytes

Read = Callable[[str, Collection[str]], bytes | None]
# the most pages of papers one listing walks, a guard against a server that pages forever:
# 25 a page, 4,000 pages is 100,000 papers. the date floor is what bounds a real listing
MAX_PAGES = 4000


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
        if (urlsplit(url).hostname or "").lower() != host.lower():
            continue
        label = " ".join(str(file.get("name") or "").split())
        named = title if n == 0 and main else (f"{title} – {label}" if label else title)
        yield Entry(url, "document", when, named)


def list_papers(host: str, since: date | None = None, read: Read = _read_bytes,
                sleep: Callable[[float], None] = time.sleep, pause: float = 1.0
                ) -> Iterator[Entry]:
    """every file of every paper the host's bodies list, created since `since` if given"""
    found = system(host, read)
    if found is None:
        return
    bodies = _json(found["body"], host, read) or {}
    for body in bodies.get("data", []):
        url = body.get("paper") if isinstance(body, dict) else None
        if not url:
            continue
        if since is not None:
            url += "?" + urlencode({"created_since": f"{since.isoformat()}T00:00:00"})
        for _ in range(MAX_PAGES):
            page = _json(url, host, read)
            if page is None:
                break
            for paper in page.get("data", []):
                if isinstance(paper, dict) and not paper.get("deleted"):
                    yield from _entries(paper, host)
            url = (page.get("links") or {}).get("next")
            if not url:
                break
            sleep(pause)  # one listing is hundreds of requests: politely
