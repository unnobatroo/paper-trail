"""an official site's documents, read once into the corpus the evidence search can match against

list_source: every url the site's sitemaps list (cheap: a few hundred requests for a whole
site). build: read the next batch into pages and chunks, newest first, taking turns across
kinds, nothing older than the strategy, politely (robots.txt, a pause between pages), and list
the documents each page links, which sitemaps don't (a site's reports, a decision's pdf)
"""

from __future__ import annotations

import time
from collections.abc import Callable, Iterator
from dataclasses import replace
from datetime import date
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from ..domain.models import saved_id
from ..repositories.corpus import CorpusItem, CorpusRepository
from ..sources import oparl, sitemaps
from ..sources.fetch import FetchedPage
from ..sources.office import UnsupportedFormat
from ..sources.sitemaps import Entry
from ..sources.web_search import host_of
from .evidence.reading import PageReader

# the user agent robots.txt rules are read for, the one fetch sends
_AGENT = "paper-trail"
# query parameters that change how a file is served, not which file it is
_PRESENTATION = {"download", "ver", "v", "utm_source", "utm_medium", "utm_campaign"}
_INSERT_BATCH = 1000
# the most of one document the corpus reads: about 120 pages of text, ~150 chunks to embed. one
# 2,000-page annex would otherwise hold a batch on a single document; the reports that matter (a
# climate plan's yearly implementation report) are well under this
MAX_DOCUMENT_CHARS = 300_000
# an html page with less text than this is a cookie banner and a heading: a job ad taken down, an
# award notice, a newsletter stub. on jozsefvaros.hu every page under 400 characters was one of
# those, and real content starts above 1,000. a short pdf is still a document: it's kept
MIN_PAGE_CHARS = 400
# what any site publishes as content, whatever its language: posts, pages, the documents pages
# link and feeds carry, and sitemaps that don't say ("sitemap.xml" lists everything as "")
CONTENT_KINDS = ("", "post", "posts", "page", "pages", "news", "document", "feed")


def list_any(host: str, since: date | None = None) -> Iterator[Entry]:
    """what a source lists: an OParl endpoint's papers (a German council's decisions and
    reports, with their names and dates), else the site's sitemaps"""
    if oparl.system(host) is not None:
        return oparl.list_papers(host, since)
    return sitemaps.list_site(host)


def canonical(url: str) -> str:
    """one address per document: without a #fragment or ?download=force-style parameters"""
    parts = urlsplit(url)
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if k not in _PRESENTATION])
    return urlunsplit((parts.scheme, parts.netloc.lower(), parts.path, query, ""))


def _on(url: str, host: str) -> bool:
    """on this site itself: a subdomain is a site of its own, with its own robots.txt"""
    return host_of(url) == host


class CorpusService:
    def __init__(self, corpus: CorpusRepository, reader: PageReader,
                 list_site: Callable[[str, date | None], Iterator[Entry]] = list_any,
                 robots=sitemaps.robots_rules, pause: float = 1.0, sleep=time.sleep,
                 max_chars: int = MAX_DOCUMENT_CHARS):
        self._corpus = corpus
        self._reader = reader
        self._list_site = list_site
        self._robots = robots
        self._pause = pause
        self._sleep = sleep
        self._max_chars = max_chars

    def list_source(self, host: str, say: Callable[[str], None] = lambda _m: None,
                    since: date | None = None) -> int:
        """list every url the site's sitemaps (or OParl papers) name; how many were new.
        `since` spares a listing that can ask for it (OParl) the years nobody will read"""
        added, batch = 0, []
        try:
            for n, entry in enumerate(self._list_site(host, since), 1):
                batch.append(CorpusItem(url=canonical(entry.url), host=host, kind=entry.kind,
                                        title=entry.title, listed_on=entry.listed_on,
                                        found_on="sitemap"))
                if len(batch) >= _INSERT_BATCH:
                    added += self._corpus.add(batch)
                    batch = []
                    say(f"Listed {n:,} pages of {host}…")
        finally:
            # a listing that fails part way (an OParl read, its page limit) keeps what it
            # listed; the error still reaches the job, so it isn't reported as done
            added += self._corpus.add(batch)
        return added

    def build(self, host: str, limit: int, since: date | None = None,
              kinds: list[str] | None = None,
              say: Callable[[str], None] = lambda _m: None) -> dict[str, int]:
        """read and index the next `limit` listed items of a site, of the kinds given (a site's
        staff pages, vehicles and office hours are listed but aren't evidence of anything)"""
        reading = SiteReading(host, self._robots(host), self._corpus, self._reader,
                              self._pause, self._sleep, self._max_chars)
        batch = self._corpus.next_batch(host, limit, since, kinds)
        for n, item in enumerate(batch, 1):
            say(f"Reading {n}/{len(batch)} of {host} — {item.url[:80]}")
            reading.read(item)
        return reading.counts


class SiteReading:
    """reads one site's listed items into the corpus, and counts how each one ended"""

    def __init__(self, host: str, rules: sitemaps.RobotsRules, corpus: CorpusRepository,
                 reader: PageReader, pause: float, sleep: Callable[[float], None],
                 max_chars: int):
        self._host = host
        self._rules = rules
        self._corpus = corpus
        self._reader = reader
        self._pause = max(pause, float(rules.crawl_delay(_AGENT) or 0))
        self._sleep = sleep
        self._max_chars = max_chars
        self.counts = {"indexed": 0, "failed": 0, "skipped": 0, "chunks": 0,
                       "documents listed": 0, "cut short": 0}

    def read(self, item: CorpusItem) -> None:
        """one item, from its address to searchable text. it ends indexed, skipped or failed"""
        if not self._rules.can_fetch(_AGENT, item.url):
            self._skip(item, "robots.txt disallows it")
            return
        page = self._download(item)
        if page is None:
            return
        self._list_documents(item, page)
        reason = _not_evidence(page)
        if reason:
            self._skip(item, reason)
            return
        self._index(item, self._shorten(self._name(item, page)))

    def _download(self, item: CorpusItem) -> FetchedPage | None:
        """the page, or None once the item is marked as skipped or failed"""
        try:
            page = self._reader.read(item.url, {self._host}, may=self._may_follow)
        except UnsupportedFormat as exc:  # not this deployment's to read: never retried
            self._sleep(self._pause)
            self._skip(item, str(exc))
            return None
        except Exception as exc:  # one bad document must not end the batch
            page, error = None, f"{type(exc).__name__}: {exc}"
        else:
            error = "unreadable or empty"
        self._sleep(self._pause)
        if page is None:
            self._fail(item, error)
        return page

    def _may_follow(self, url: str) -> bool:
        """a further request (a cover's pdf, a redirect): on this site itself, where these
        robots.txt rules hold (a subdomain has its own), allowed, after the delay"""
        if not _on(url, self._host) or not self._rules.can_fetch(_AGENT, url):
            return False
        self._sleep(self._pause)
        return True

    def _list_documents(self, item: CorpusItem, page: FetchedPage) -> None:
        """the documents the page links wait to be read in turn, even if the page isn't kept"""
        documents = [CorpusItem(url=canonical(d), host=self._host, kind="document",
                                listed_on=item.listed_on, found_on=item.url)
                     for d in page.documents if _on(d, self._host)]
        self.counts["documents listed"] += self._corpus.add(documents)

    def _name(self, item: CorpusItem, page: FetchedPage) -> FetchedPage:
        """the listing's name for it (an OParl paper's) beats a file name"""
        if not item.title:
            return page
        # the text may be indexed already (the same pdf at another address): its stored page
        # keeps the name too, without embedding anything again
        self._corpus.retitle_page(page.url, item.title)
        return replace(page, title=item.title)

    def _shorten(self, page: FetchedPage) -> FetchedPage:
        if len(page.text) <= self._max_chars:
            return page
        self.counts["cut short"] += 1
        return replace(page, text=page.text[:self._max_chars])

    def _index(self, item: CorpusItem, page: FetchedPage) -> None:
        try:
            chunks = self._reader.index_page(page, lambda _w: None)
        except Exception as exc:  # the embedding server refused it: this one fails, not all
            self._fail(item, f"indexing: {type(exc).__name__}: {exc}")
            return
        self.counts["chunks"] += chunks
        self._corpus.indexed(saved_id(item.id), page.url, page.title)
        self.counts["indexed"] += 1

    def _skip(self, item: CorpusItem, reason: str) -> None:
        self._corpus.skipped(saved_id(item.id), reason)
        self.counts["skipped"] += 1

    def _fail(self, item: CorpusItem, error: str) -> None:
        self._corpus.failed(saved_id(item.id), error)
        self.counts["failed"] += 1


def _not_evidence(page: FetchedPage) -> str | None:
    """why a page that could be read isn't worth keeping, or None when it is"""
    if page.navigation:  # a site map or an index
        return "mostly links: navigation, not content"
    if page.html and len(page.text.strip()) < MIN_PAGE_CHARS:
        return "too little text to be evidence"
    return None
