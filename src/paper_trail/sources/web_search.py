"""search providers: searxng, ddgs (no key) and a jsonl fixture for tests

providers are dumb, the evidence service owns the ssrf allowlist
"""

from __future__ import annotations

import json
import re
import time
from collections.abc import Callable, Collection
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit

import requests
from tenacity import (
    Retrying,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_incrementing,
)


@dataclass
class SearchHit:
    url: str
    title: str
    snippet: str


def host_of(url: str) -> str:
    """the url's host, lowercase, without a port or credentials; "" when it has none, or when the
    url is malformed"""
    try:
        return (urlsplit(url).hostname or "").lower()
    except ValueError:
        return ""


def full_address(base: str, link: str) -> str | None:
    """a link found on the page at `base` as a whole url. None when it's malformed
    ("http://[x/a.pdf"): sites have such links, and one mustn't cost the page"""
    try:
        return urljoin(base, link)
    except ValueError:
        return None


def allowed(url: str, domains: Collection[str]) -> bool:
    """url on an allowed domain (or subdomain)? a malformed one isn't"""
    try:
        parsed = urlsplit(url)
    except ValueError:
        return False
    # hostname not netloc, "user@evil.test" / ":443" must not sneak through
    if parsed.scheme not in {"http", "https"} or parsed.username or parsed.password:
        return False
    host = host_of(url)
    return any(host == d or host.endswith("." + d) for d in domains)


def address(url: str) -> str:
    """host, path and query, so that we recognise the same file whatever its ?ver= says, while
    ?p=10 and ?p=20 stay two pages. a malformed one is only itself"""
    try:
        parts = urlsplit(url)
    except ValueError:
        return url
    query = urlencode(sorted((k, v) for k, v in parse_qsl(parts.query) if k != "ver"))
    where = f"{host_of(url)}{parts.path.rstrip('/')}"
    return f"{where}?{query}" if query else where


class SearchUnavailable(Exception):
    """the search engine answered, but couldn't search: its engines were down or rate limited"""


class SearchProvider(Protocol):
    def search(self, query: str, max_results: int = 5) -> list[SearchHit]: ...


class DdgSearch:
    """ddgs, two retries with backoff, a total failure bubbles up so the caller skips the domain"""

    @retry(stop=stop_after_attempt(3), wait=wait_incrementing(start=1.5, increment=1.5),
           reraise=True)
    def search(self, query: str, max_results: int = 5) -> list[SearchHit]:
        from ddgs import DDGS

        with DDGS() as ddgs:
            return [SearchHit(url=r.get("href", ""), title=r.get("title", ""),
                              snippet=r.get("body", ""))
                    for r in ddgs.text(query, max_results=max_results)]


class FixtureSearch:
    """cached results, one json object per line:

        {"query_substring": "utcafásítás", "url": "...", "title": "...", "snippet": "..."}

    hit when query_substring is in the query
    """

    def __init__(self, fixture_path: Path):
        text = fixture_path.read_text(encoding="utf-8") if fixture_path.exists() else ""
        self._rows = [json.loads(line) for line in text.splitlines() if line.strip()]

    def search(self, query: str, max_results: int = 5) -> list[SearchHit]:
        hits = [
            SearchHit(url=r["url"], title=r.get("title", ""), snippet=r.get("snippet", ""))
            for r in self._rows
            if r["query_substring"].lower() in query.lower()
        ]
        return hits[:max_results]


def get_search_provider(name: str, fixture_dir: Path, searxng_url: str = "",
                        domains: Collection[str] = ()) -> SearchProvider:
    if name == "fixture":
        return FixtureSearch(fixture_dir / "search_results.jsonl")
    if name == "searxng":
        return SearxngSearchProvider(searxng_url, domains)
    return DdgSearch()


class SearxngSearchProvider:
    """private searxng, one request per scoped domain

    the evidence service scopes each query with site:<domain> from its allowlist. first
    site token = the scope, any later one came from commitment text and gets dropped.
    results off the scope are tossed, the fetch allowlist is still the hard wall
    """

    def __init__(self, base_url: str, domains: Collection[str] = (), timeout: float = 20,
                 attempts: int = 3, sleep: Callable[[float], None] = time.sleep):
        self.base_url = base_url.rstrip("/")
        self.domains = tuple(domains)  # used only for unscoped queries
        self.timeout = timeout
        self.attempts, self._sleep = attempts, sleep
        self._general: frozenset[str] | None = None

    def _engines(self) -> frozenset[str] | None:
        """the engines a plain query goes to (enabled, in the general category), from the
        instance's /config; None when it doesn't say"""
        if self._general is None:
            try:
                response = requests.get(self.base_url + "/config", timeout=self.timeout)
                response.raise_for_status()
                self._general = frozenset(
                    e["name"] for e in response.json().get("engines", [])
                    if e.get("enabled") and "general" in e.get("categories", ()))
            except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
                return None
        return self._general or None

    def _results(self, domain: str, terms: str) -> list[dict]:
        """one scoped query's results, retried with backoff. searxng answers 200 with no results
        when its engines time out or are rate limited. with every engine down that is a failed
        search, not an empty one; with one always-blocked engine and the rest answering, an
        empty result is still an answer. an instance that won't say its engines gets the
        benefit of the doubt"""
        retrying = Retrying(
            stop=stop_after_attempt(self.attempts),
            wait=wait_incrementing(start=1.5, increment=1.5), sleep=self._sleep, reraise=True,
            retry=retry_if_exception_type((requests.RequestException, ValueError,
                                           SearchUnavailable)))
        return retrying(self._query, domain, terms)

    def _query(self, domain: str, terms: str) -> list[dict]:
        response = requests.get(self.base_url + "/search", params={
            "q": f"site:{domain} {terms}", "format": "json"}, timeout=self.timeout)
        response.raise_for_status()
        body = response.json()
        results = body.get("results") or []
        down = body.get("unresponsive_engines") or []
        names = {e[0] if isinstance(e, list | tuple) else str(e) for e in down}
        engines = self._engines() if not results and names else None
        if engines and engines <= names:
            raise SearchUnavailable(f"no engine answered: {', '.join(sorted(names))}")
        return results

    def search(self, query: str, max_results: int = 5) -> list[SearchHit]:
        scope = re.match(r"\s*site:(\S+)", query)
        terms = re.sub(r"\bsite:\S+", "", query).strip()
        domains = (scope.group(1).lower(),) if scope else self.domains
        hits, seen = [], set()
        for domain in domains:
            for row in self._results(domain, terms):
                url = row.get("url", "")
                if url not in seen and allowed(url, domains):
                    seen.add(url)
                    hits.append(SearchHit(url, row.get("title", ""), row.get("content", "")))
        return hits[:max_results]
