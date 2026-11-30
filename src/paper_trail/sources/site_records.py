"""a site's own search over its records: council decisions, contracts, grants, notices

municipal sites are often WordPress, and WordPress answers /wp-json/wp/v2/<type>?search=
for every published record type. a web search engine knows a handful of these pages; the
site's own search covers all of them (jozsefvaros.hu: 11,496 council decisions).

which types count as records is per language/country (the profile's record_types); a
site's ordinary posts are always searched. what a site offers is read once from its
/wp-json/ index
"""

from __future__ import annotations

import html
import json
import re
from collections.abc import Collection
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from threading import Lock
from urllib.parse import urlencode

import requests

from .fetch import read_capped, safe_get
from .web_search import SearchHit

_ROUTE = re.compile(r"/wp/v2/([a-z0-9_-]+)")
_TAGS = re.compile(r"<[^>]+>")
# reciprocal rank fusion's damping constant, the usual 60
_RRF_K = 60
# a lone word matching more records than this names nothing in particular ("program",
# "önkormányzat"): the site's own count says how specific a word is there
_GENERIC = 40
# record searches in flight at once, per site
_PARALLEL = 6


def _get_json(url: str, domains: Collection[str]) -> tuple[object, int | None]:
    """the answer and, for a search, how many records match in all (X-WP-Total)"""
    with safe_get(url, domains) as resp:
        resp.raise_for_status()
        content = read_capped(resp)
        total = resp.headers.get("X-WP-Total")
    if content is None:
        raise requests.RequestException("record search answer too large")
    return json.loads(content), int(total) if total and total.isdigit() else None


# answers that mean "this site has no such api", as opposed to "try again later"
_ABSENT = {401, 403, 404, 405, 410, 501}


def _title(row: dict) -> str:
    """a record's title as text: wordpress sends it as html ("699/2025 &#8211; <b>…</b>")"""
    title = row.get("title")
    rendered = title.get("rendered") if isinstance(title, dict) else title
    return html.unescape(_TAGS.sub("", rendered if isinstance(rendered, str) else "")).strip()


def _hits(rows: object) -> list[SearchHit]:
    """a search answer as hits; anything but a list of records with links is malformed"""
    if not isinstance(rows, list):
        raise ValueError("record search answer is not a list")
    return [SearchHit(url=row["link"], title=_title(row), snippet="")
            for row in rows if isinstance(row, dict) and isinstance(row.get("link"), str)]


@dataclass
class RecordSearch:
    """one site's record search: what it found, and how many requests it made and lost"""
    hits: list[SearchHit] = field(default_factory=list)
    asked: int = 0
    failed: int = 0


def fuse(rankings: list[list[SearchHit]]) -> list[SearchHit]:
    """reciprocal rank fusion: a record high in several lists beats one top of a single list"""
    scores: dict[str, float] = {}
    first: dict[str, SearchHit] = {}
    for ranking in rankings:
        for rank, hit in enumerate(ranking):
            scores[hit.url] = scores.get(hit.url, 0.0) + 1.0 / (_RRF_K + rank + 1)
            first.setdefault(hit.url, hit)
    return [first[url] for url in sorted(scores, key=lambda u: -scores[u])]


class SiteRecords:
    def __init__(self, record_types: Collection[str], per_query: int = 5, get=_get_json):
        self._types = tuple(record_types)
        self._per_query = per_query
        self._get = get
        # what a site answered; a site that failed to answer is asked again next time
        self._offered: dict[str, tuple[str, ...]] = {}
        self._lock = Lock()

    def _searchable(self, domain: str) -> tuple[str, ...]:
        """the record types this site publishes, posts first; none when it has no such api.
        only a definite answer is remembered: an unreachable site or a temporary error (a 503,
        a 429) raises, and the site is asked again next time"""
        with self._lock:
            if domain not in self._offered:
                try:
                    index, _ = self._get(f"https://{domain}/wp-json/", {domain})
                except requests.HTTPError as exc:
                    status = exc.response.status_code if exc.response is not None else None
                    if status not in _ABSENT:
                        raise
                    index = {}  # it answered: no such api here
                except ValueError:  # not json: no such api here
                    index = {}
                routes = index.get("routes") if isinstance(index, dict) else None
                routes = routes if isinstance(routes, dict) else {}
                have = {m.group(1) for r in routes
                        if isinstance(r, str) and (m := _ROUTE.fullmatch(r))}
                self._offered[domain] = tuple(t for t in ("posts", *self._types) if t in have)
            return self._offered[domain]

    def search(self, domain: str, queries: list[str], limit: int) -> RecordSearch:
        """every query against every record type the site has, fused into one ranking. a
        one-word query that matches too much of a collection is left out of it. raises
        requests.RequestException when the site can't be reached at all, or when every
        request failed; a site without the api gives a search that asked nothing"""
        asks = [(base, query) for base in self._searchable(domain) for query in queries]
        # each ask is a small independent request: in parallel, a site's search costs one
        # round trip, not one per record type and query
        with ThreadPoolExecutor(max_workers=_PARALLEL) as pool:
            answers = list(pool.map(lambda ask: self._ask(domain, *ask), asks))
        failed = sum(a is None for a in answers)
        if asks and failed == len(asks):
            raise requests.RequestException(f"every record search on {domain} failed")
        return RecordSearch(hits=fuse([a for a in answers if a])[:limit], asked=len(asks),
                            failed=failed)

    def _ask(self, domain: str, base: str, query: str) -> list[SearchHit] | None:
        """one record type, one query; None when the request or its answer failed"""
        params = urlencode({"search": query, "per_page": self._per_query, "_fields": "link,title"})
        try:
            rows, total = self._get(f"https://{domain}/wp-json/wp/v2/{base}?{params}", {domain})
            hits = _hits(rows)
        except (requests.RequestException, ValueError):
            return None
        if " " not in query and total is not None and total > _GENERIC:
            return []
        return hits
