"""a site's own list of its pages: sitemaps (the ones robots.txt names, else the usual places) and
feeds. one parser for both uses: SitemapCrawler (a few documents for an evidence search) and
list_site (every page of a site, for the corpus)
"""
import re
import xml.etree.ElementTree as ET
from collections import deque
from collections.abc import Callable, Collection, Iterator
from dataclasses import dataclass
from datetime import date
from urllib.parse import parse_qsl, urlsplit
from xml.parsers import expat

import requests
from protego import Protego

from ..domain.models import OfficialSource
from .fetch import read_capped, safe_get
from .web_search import allowed, full_address, host_of

# where sites keep their sitemap when robots.txt doesn't say (wordpress core, yoast, the default)
_USUAL = ("wp-sitemap.xml", "sitemap_index.xml", "sitemap.xml")
_SITEMAP_LINE = re.compile(r"(?im)^\s*sitemap:\s*(\S+)")
# a sitemap's file name says what it lists: wp-sitemap-posts-dontesek-3.xml -> "dontesek",
# post-sitemap2.xml -> "post"
_KIND = re.compile(r"^(?:wp-sitemap-(?:posts|taxonomies|users)-)?(.+?)(?:[-_]sitemap)?-?\d*\.xml$",
                   re.I)
_DATE_IN_PATH = re.compile(r"/((?:19|20)\d\d)/(0[1-9]|1[0-2])/")
# a year inside the last part of the address: /dontes/699-2025-budapest-…/ was decided in 2025
_YEAR_IN_SLUG = re.compile(r"(?:^|[-_/])((?:19|20)\d\d)(?=[-_/.]|$)")
# sitemaps of archives (tags, categories, authors), not of content
_NOT_CONTENT = re.compile(r"^wp-sitemap-(?:taxonomies|users)-|^(?:category|post_tag|author|tag)"
                          r"-sitemap", re.I)


@dataclass(frozen=True)
class Entry:
    """one url a sitemap or feed lists"""
    url: str
    kind: str = ""
    listed_on: date | None = None
    # a name the listing gives it (an OParl paper's), better than a file's own
    title: str = ""


def _download(url: str, domains: Collection[str]) -> bytes:
    """the file at this address; raises when the site doesn't give it, or it's too big to read"""
    response = safe_get(url, domains)
    try:
        response.raise_for_status()
        content = read_capped(response)
    finally:  # streamed: close it, or a 404 leaks the socket
        getattr(response, "close", lambda: None)()
    if content is None:
        raise requests.RequestException(f"{url} is too big to read")
    return content


def _read(url: str, domains: Collection[str]) -> bytes | None:
    """the file at this address, or None when it can't be had, whatever the reason"""
    try:
        return _download(url, domains)
    except (requests.RequestException, OSError):
        return None


def _date(text: str | None, url: str) -> date | None:
    """when an entry is from: the date its address carries (/2025/06/, or a year in its name:
    699-2025-…), else its lastmod. the address first: a site moved to a new cms stamps every
    page with the move's date, so a 1990 decision can carry a 2023 lastmod. a year still to come
    is a deadline or a plan's horizon (palyazat-…-2027), not when the page is from"""
    path, today = urlsplit(url).path, date.today()
    found = _DATE_IN_PATH.search(path)
    if found and int(found.group(1)) <= today.year:
        return date(int(found.group(1)), int(found.group(2)), 1)
    year = _YEAR_IN_SLUG.search(path.rstrip("/").rsplit("/", 1)[-1])
    # a round number leading a name (/2000-trees/) is a count more often than a year; after a
    # decision's number (/1-2000-rendelet/) it is the year
    count = int(year.group(1)) % 100 == 0 and year.start(1) == 0 if year else False
    if year and int(year.group(1)) <= today.year and not count:
        return date(int(year.group(1)), 1, 1)
    if text:
        try:
            return date.fromisoformat(text.strip()[:10])
        except ValueError:
            pass
    return None


def _tag(node: ET.Element) -> str:
    """an element's name without its xml namespace"""
    return node.tag.rsplit("}", 1)[-1]


def _kind(sitemap_url: str) -> str:
    parts = urlsplit(sitemap_url)
    found = _KIND.match(parts.path.rsplit("/", 1)[-1])
    kind = found.group(1).lower() if found else ""
    if kind == "sitemap":  # TYPO3 names the kind in the query: sitemap.xml?sitemap=pages
        kind = dict(parse_qsl(parts.query)).get("sitemap", "").lower()
    return kind


def parse(content: bytes, base: str) -> tuple[list[str], list[Entry]]:
    """a sitemap or feed: the sitemaps it points to (an index) and the entries it lists. refuses
    a document declaring entities (no xml bombs)"""
    if _declares(content):
        return [], []
    try:
        root = ET.fromstring(content)
    except ET.ParseError:
        return [], []
    is_index = _tag(root) == "sitemapindex"
    if not is_index and _NOT_CONTENT.search(urlsplit(base).path.rsplit("/", 1)[-1]):
        return [], []
    kind = _kind(base)
    maps, entries = [], []
    for node in root:
        tag = _tag(node)
        # a sitemap's <url>/<sitemap>, a feed's <item> (rss) or <entry> (atom)
        if tag in {"url", "sitemap"}:
            fields = {_tag(c): (c.text or "").strip() for c in node}
            loc, when = fields.get("loc"), fields.get("lastmod")
        elif tag == "channel":  # rss: the items sit one level down
            return [], [e for item in node if _tag(item) == "item"
                        for e in _feed_item(item, base)]
        elif tag in {"item", "entry"}:
            entries += _feed_item(node, base)
            continue
        else:
            continue
        if not loc:
            continue
        loc = full_address(base, loc)
        if loc is None:
            continue
        (maps.append(loc) if is_index else entries.append(Entry(loc, kind, _date(when, loc))))
    return maps, entries


class _Declared(Exception):
    pass


def _declare(*_args):
    raise _Declared


def _declares(content: bytes) -> bool:
    """a doctype or an entity declaration, whatever the encoding (utf-16 hides it from a byte
    search): expat reads the prolog, which is all it takes"""
    parser = expat.ParserCreate()
    parser.StartDoctypeDeclHandler = parser.EntityDeclHandler = _declare
    try:
        parser.Parse(content, True)
    except _Declared:
        return True
    except expat.ExpatError:
        return False  # not xml: the parse below refuses it
    return False


def _feed_item(node: ET.Element, base: str) -> list[Entry]:
    """a feed item's page, and the document it carries (an rss or atom enclosure), if any;
    each dated from its own address first"""
    fields = {_tag(c): c for c in node}
    when = next((fields[k].text for k in ("updated", "published", "pubDate") if k in fields),
                None)
    page, documents = "", []
    for child in node:
        if _tag(child) == "link":
            rel = child.get("rel", "alternate")
            href = (child.get("href") or child.text or "").strip()
            if rel == "alternate" and href and not page:
                page = href
            elif rel == "enclosure" and href:
                documents.append(href)
    enclosure = fields.get("enclosure")  # rss
    if enclosure is not None and enclosure.get("url"):
        documents.append(enclosure.get("url"))
    found = []
    if page and (url := full_address(base, page)):
        found.append(Entry(url, "feed", _date(when, page)))
    for href in documents:
        if url := full_address(base, href):
            found.append(Entry(url, "document", _date(when, url)))
    return found


def _robots(host: str, read: Callable[[str, Collection[str]], bytes | None]) -> bytes | None:
    """a site's robots.txt, over https, else over http (an older site serves it only there).
    None when the site says it has none; raises when either address couldn't be read: the rules
    may be there"""
    failure = None
    for scheme in ("https", "http"):
        try:
            content = read(f"{scheme}://{host}/robots.txt", {host})
        except (requests.RequestException, OSError) as exc:
            if not _says_no_such_file(exc):
                failure = exc
            continue
        if content:
            return content
    if failure is None:
        return None
    # a connection error, so the worker (jobs/postgres.py) tries again later
    raise requests.ConnectionError(f"{host}'s robots.txt couldn't be read, so nothing on the site "
                                   f"was read ({type(failure).__name__})") from failure


def _says_no_such_file(exc: Exception) -> bool:
    """a 4xx answer means there is no robots.txt (RFC 9309), except 429, which asks us to wait"""
    status = getattr(getattr(exc, "response", None), "status_code", 0)
    return 400 <= status < 500 and status != 429


class RobotsRules:
    """a site's robots.txt as the corpus asks it. Protego, not the standard library's parser:
    that one matches rules as plain prefixes, so "Disallow: /suche*" or "/*?sessionid=" (both
    on stadt-muenster.de) never match anything"""

    def __init__(self, content: str):
        self._rules = Protego.parse(content)

    def can_fetch(self, agent: str, url: str) -> bool:
        return self._rules.can_fetch(url, agent)

    def crawl_delay(self, agent: str) -> float | None:
        return self._rules.crawl_delay(agent)


def robots_rules(host: str, read: Callable[[str, Collection[str]], bytes | None] = _download
                 ) -> RobotsRules:
    """what a site's robots.txt allows. a site without one allows everything; one whose
    robots.txt can't be read right now allows nothing, so this raises"""
    content = _robots(host, read)
    return RobotsRules(content.decode("utf-8", "replace") if content else "")


def sitemaps_of(host: str, read: Callable[[str, Collection[str]], bytes | None] = _download
                ) -> list[str]:
    """the sitemaps robots.txt names, else the usual places. raises when it can't be read"""
    robots = _robots(host, read)
    named = _SITEMAP_LINE.findall(robots.decode("utf-8", "replace")) if robots else []
    return named or [f"https://{host}/{name}" for name in _USUAL]


def list_site(host: str, read: Callable[[str, Collection[str]], bytes | None] = _read,
              read_robots: Callable[[str, Collection[str]], bytes | None] = _download,
              max_maps: int = 500) -> Iterator[Entry]:
    """every url a site's sitemaps list, each once, with what kind it is and when it's from.
    raises when the site's robots.txt can't be read; a sitemap that can't be read is skipped"""
    queue, seen, listed = deque(sitemaps_of(host, read_robots)), set(), set()
    while queue and len(seen) < max_maps:
        url = queue.popleft()
        if url in seen or not allowed(url, {host}):
            continue
        seen.add(url)
        content = read(url, {host})
        if not content:
            continue
        maps, entries = parse(content, url)
        queue.extend(maps)
        for entry in entries:
            # this host's own pages only: a subdomain is a site of its own, with its own robots.txt
            if entry.url not in listed and host_of(entry.url) == host.lower():
                listed.add(entry.url)
                yield entry


class SitemapCrawler:
    """a few of a site's documents (pdfs) from its sitemaps and feed, for an evidence search"""

    def __init__(self, max_maps: int = 20, max_urls: int = 200):
        self.max_maps, self.max_urls = max_maps, max_urls

    def discover(self, domains: Collection[str], warn: Callable[[str], None]
                 ) -> list[OfficialSource]:
        """a site whose robots.txt can't be read is skipped, and warn says so"""
        # every robots.txt first: one site's sitemap may name another's, which may be skipped
        starts: list[list[str]] = []
        skipped: set[str] = set()
        for domain in sorted(domains):
            try:
                starts.append([*sitemaps_of(domain), f"https://{domain}/feed/"])
            except requests.ConnectionError:
                skipped.add(domain)
                warn(f"{domain}'s robots.txt couldn't be read, so its sitemap wasn't searched "
                     "for documents.")
        documents: dict[str, OfficialSource] = {}
        for start in starts:
            queue = deque(start)
            seen: set[str] = set()
            while queue and len(seen) < self.max_maps and len(documents) < self.max_urls:
                url = queue.popleft()
                if url in seen or not allowed(url, domains) or host_of(url) in skipped:
                    continue
                seen.add(url)
                content = _read(url, domains)
                if not content:
                    continue
                maps, entries = parse(content, url)
                queue.extend(m for m in maps if len(queue) < self.max_maps)
                for entry in entries:
                    path = urlsplit(entry.url).path
                    if allowed(entry.url, domains) and path.lower().endswith(".pdf"):
                        documents[entry.url] = OfficialSource(
                            url=entry.url, title=path.rsplit("/", 1)[-1],
                            publisher=host_of(entry.url))
                        if len(documents) >= self.max_urls:
                            break
        return list(documents.values())
