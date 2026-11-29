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


def _title(row: dict) -> str:
    """a record's title as text: wordpress sends it as html ("699/2025 &#8211; <b>…</b>")"""
    return html.unescape(_TAGS.sub("", row.get("title", {}).get("rendered", ""))).strip()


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
        a site that couldn't be reached raises, and is asked again next time"""
        with self._lock:
            if domain not in self._offered:
                try:
                    index, _ = self._get(f"https://{domain}/wp-json/", {domain})
                except (requests.HTTPError, ValueError):  # it answered: no such api here
                    index = {}
                routes = index.get("routes", {}) if isinstance(index, dict) else {}
                have = {m.group(1) for r in routes if (m := _ROUTE.fullmatch(r))}
                self._offered[domain] = tuple(t for t in ("posts", *self._types) if t in have)
            return self._offered[domain]

    def search(self, domain: str, queries: list[str], limit: int) -> list[SearchHit]:
        """every query against every record type the site has, fused into one ranking. a
        one-word query that matches too much of a collection is left out of it. raises
        requests.RequestException when the site can't be reached"""
        asks = [(base, query) for base in self._searchable(domain) for query in queries]
        # each ask is a small independent request: in parallel, a site's search costs one
        # round trip, not one per record type and query
        with ThreadPoolExecutor(max_workers=_PARALLEL) as pool:
            rankings = list(pool.map(lambda ask: self._ask(domain, *ask), asks))
        return fuse([r for r in rankings if r])[:limit]

    def _ask(self, domain: str, base: str, query: str) -> list[SearchHit]:
        params = urlencode({"search": query, "per_page": self._per_query, "_fields": "link,title"})
        try:
            rows, total = self._get(f"https://{domain}/wp-json/wp/v2/{base}?{params}", {domain})
        except (requests.RequestException, ValueError):
            return []
        if " " not in query and total is not None and total > _GENERIC:
            return []
        return [SearchHit(url=row["link"], title=_title(row), snippet="")
                for row in rows if isinstance(row, dict) and row.get("link")]
