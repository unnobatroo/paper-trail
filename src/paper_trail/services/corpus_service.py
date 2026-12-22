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

from ..repositories.corpus import CorpusItem, CorpusRepository
from ..sources import oparl, sitemaps
from ..sources.office import UnsupportedFormat
from ..sources.sitemaps import Entry
from ..sources.web_search import host_of
from .evidence_service import EvidenceService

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
    def __init__(self, corpus: CorpusRepository, evidence: EvidenceService,
                 list_site: Callable[[str, date | None], Iterator[Entry]] = list_any,
                 robots=sitemaps.robots_rules, pause: float = 1.0, sleep=time.sleep,
                 max_chars: int = MAX_DOCUMENT_CHARS):
        self._corpus = corpus
        self._evidence = evidence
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
        rules = self._robots(host)
        pause = max(self._pause, float(rules.crawl_delay(_AGENT) or 0))
        counts = {"indexed": 0, "failed": 0, "skipped": 0, "chunks": 0, "documents listed": 0,
                  "cut short": 0}
        batch = self._corpus.next_batch(host, limit, since, kinds)
        for n, item in enumerate(batch, 1):
            say(f"Reading {n}/{len(batch)} of {host} — {item.url[:80]}")
            if not rules.can_fetch(_AGENT, item.url):
                self._corpus.skipped(item.id, "robots.txt disallows it")
                counts["skipped"] += 1
                continue
            def may(url: str) -> bool:
                """a further request (a cover's pdf, a redirect): on this site itself, where these
                robots.txt rules hold (a subdomain has its own), allowed, after the delay"""
                if not _on(url, host) or not rules.can_fetch(_AGENT, url):
                    return False
                self._sleep(pause)
                return True

            try:
                page = self._evidence.read(item.url, {host}, may=may)
            except UnsupportedFormat as exc:  # not this deployment's to read: never retried
                self._sleep(pause)
                self._corpus.skipped(item.id, str(exc))
                counts["skipped"] += 1
                continue
            except Exception as exc:  # one bad document must not end the batch
                page, error = None, f"{type(exc).__name__}: {exc}"
            else:
                error = "unreadable or empty"
            self._sleep(pause)
            if page is None:
                self._corpus.failed(item.id, error)
                counts["failed"] += 1
                continue
            documents = [CorpusItem(url=canonical(d), host=host, kind="document",
                                    listed_on=item.listed_on, found_on=item.url)
                         for d in page.documents if _on(d, host)]
            counts["documents listed"] += self._corpus.add(documents)
            if page.navigation:
                # a site map or an index: its documents are listed, the page isn't evidence
                self._corpus.skipped(item.id, "mostly links: navigation, not content")
                counts["skipped"] += 1
                continue
            if page.html and len(page.text.strip()) < MIN_PAGE_CHARS:
                # its documents are listed above: a call whose substance is its pdf still counts
                self._corpus.skipped(item.id, "too little text to be evidence")
                counts["skipped"] += 1
                continue
            if item.title:  # the listing's name for it (an OParl paper's) beats a file name
                page = replace(page, title=item.title)
                # the text may be indexed already (the same pdf at another address): its
                # stored page keeps the name too, without embedding anything again
                self._corpus.retitle_page(page.url, item.title)
            if len(page.text) > self._max_chars:
                page = replace(page, text=page.text[:self._max_chars])
                counts["cut short"] += 1
            try:
                chunks = self._evidence.index_page(page, lambda _w: None)
            except Exception as exc:  # the embedding server refused it: this one fails, not all
                self._corpus.failed(item.id, f"indexing: {type(exc).__name__}: {exc}")
                counts["failed"] += 1
                continue
            counts["chunks"] += chunks
            self._corpus.indexed(item.id, page.url, page.title)
            counts["indexed"] += 1
        return counts
