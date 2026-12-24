"""step 1: which official pages could show that a commitment was kept?

we ask a web search engine and each site's own search, and add the pages in our source registry
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlsplit

import requests

from ...domain.models import Commitment, OfficialSource
from ...ml.lang import LanguageProfile
from ...ml.queries import frame_words, keyword_queries, stemmer_for
from ...repositories.evidence import EvidenceRepository
from ...sources.site_records import SiteRecords
from ...sources.web_search import SearchProvider, SearchUnavailable, allowed, host_of
from .run import Run

WEB_RESULTS_PER_SITE = 5
# records a site's own search may add per site: decisions, contracts, grants
RECORDS_PER_SITE = 8

# a "title" that's just a filename
_FILENAME = re.compile(r"\.(pdf|docx?|xlsx?|pptx?|odt|ods|rtf|csv|txt|zip)$", re.I)


@dataclass
class Sources:
    """where to look for one commitment"""
    registry: list[OfficialSource]
    # every site we may read
    domains: set[str]
    # the sites of whoever owns the thing the commitment is about, such as the water company
    owner_domains: set[str]
    owner_name: str

    def publisher(self, url: str) -> str:
        """who published a page, from the registry. an unknown site gets its hostname, never a
        guess"""
        host = host_of(url)
        for source in self.registry:
            known = host_of(source.url)
            if known and (host == known or host.endswith("." + known)
                          or known.endswith("." + host)):
                return source.publisher or host
        return host

    def title(self, url: str, downloaded_title: str) -> str:
        """a page's title. a download is often named after its file, the registry knows better"""
        if downloaded_title == url or _FILENAME.search(downloaded_title):
            for source in self.registry:
                if source.title and address(source.url) == address(url):
                    return source.title
        return downloaded_title


class PageFinder:
    def __init__(self, repo: EvidenceRepository, search: SearchProvider, profile: LanguageProfile,
                 records: SiteRecords | None = None, crawler=None,
                 allowed_domains: tuple[str, ...] = ()):
        self._repo = repo
        self._search = search
        self._profile = profile
        self.records = records
        self._crawler = crawler
        self._extra_domains = {d.lower() for d in allowed_domains}
        # made once: frame_words remembers its answers by it
        self._stem = stemmer_for(profile.search_stem, profile.stemmer)

    def sources_for(self, commitment: Commitment) -> Sources:
        """the municipality's own sites, plus those of the asset's owner. searching only the
        district's site for a water main would wrongly show a gap"""
        owner = commitment.asset_owner_jurisdiction
        registry = [s for s in self._repo.official_sources() if s.jurisdiction in (None, owner)]
        municipal_domains = self.allowed_domains([s for s in registry if s.jurisdiction is None])
        owner_sources = [s for s in registry if s.jurisdiction == owner]
        owner_domains = self.allowed_domains(owner_sources) - municipal_domains
        owner_name = next((s.publisher for s in owner_sources if s.publisher), "")
        return Sources(registry, municipal_domains | owner_domains, owner_domains, owner_name)

    def allowed_domains(self, registry: list[OfficialSource]) -> set[str]:
        """the only sites we download from: the configured ones and every registry site"""
        # host_of drops the port: "x.hu:8443" would never match a downloaded page's host
        return self._extra_domains | {host for s in registry if (host := host_of(s.url))}

    def crawl(self, commitment: Commitment, run: Run) -> None:
        """add the documents the sites' sitemaps list to the registry, when a crawler is on"""
        if self._crawler is None:
            return
        try:
            domains = self.sources_for(commitment).domains
            for source in self._crawler.discover(domains, run.warn):
                self._repo.upsert_official_source(source)
        except Exception as exc:
            run.warn(f"Source discovery failed ({type(exc).__name__})")

    def find(self, commitment: Commitment, sources: Sources, run: Run) -> list[str]:
        """the addresses worth reading, each once"""
        if not sources.domains:
            run.warn("No evidence sources configured — the official_sources registry "
                     "is empty and ALLOWED_DOMAINS is unset.")
        question = _short_question(commitment)
        keywords = self._keywords(commitment)
        urls: list[str] = []
        for domain in sorted(sources.domains):
            # the owner's name narrows a big utility's site down to the right asset
            owner = sources.owner_name if domain in sources.owner_domains else ""
            urls += self._search_web(domain, f"{question} {owner}".strip(), run)
            if keywords and self.records:
                urls += self._search_records(self.records, domain, keywords, run)
        urls += [source.url for source in sources.registry]

        urls = [url.split("#")[0] for url in urls]
        strategies = strategy_addresses(self._repo)
        return [url for url in dict.fromkeys(urls)
                if allowed(url, sources.domains) and can_be_evidence(url, strategies)]

    def _search_web(self, domain: str, question: str, run: Run) -> list[str]:
        try:
            hits = self._search.search(f"site:{domain} {question}",
                                       max_results=WEB_RESULTS_PER_SITE)
        except Exception as exc:  # this site goes unsearched; the others still count
            run.warn(f"The web search of {domain} failed ({_safe_reason(exc)}); "
                     "it wasn't searched.")
            return []
        run.answered = True
        return [hit.url for hit in hits]

    def _search_records(self, records: SiteRecords, domain: str, keywords: list[str],
                        run: Run) -> list[str]:
        """the site's own search reaches decisions and contracts that a web search engine never
        indexed"""
        try:
            found = records.search(domain, keywords, RECORDS_PER_SITE)
        except requests.RequestException as exc:
            run.warn(f"{domain}'s own record search couldn't be reached "
                     f"({type(exc).__name__}); its decisions weren't searched.")
            return []
        # a site without such a search was asked nothing, so it answered nothing
        if found.asked > found.failed:
            run.answered = True
        if found.failed:
            run.warn(f"{found.failed} of {found.asked} record searches on "
                     f"{domain} failed; some of its decisions weren't searched.")
        return [hit.url for hit in found.hits]

    def _keywords(self, commitment: Commitment) -> list[str]:
        """what to ask a site's own search: the title's telling words, without the ones every
        commitment of the strategy shares"""
        if self.records is None:
            return []
        stopwords = self._profile.title_stopwords
        shared = frame_words(tuple(self._repo.strategy_titles()), frozenset(stopwords), self._stem)
        return keyword_queries(commitment.title, stopwords, shared, self._stem)


def _short_question(commitment: Commitment) -> str:
    """a full sentence finds nothing in a search engine: about ten words and the code do"""
    return " ".join(commitment.title.split()[:10] + [commitment.code or ""]).strip()


def strategy_addresses(repo: EvidenceRepository) -> set[str]:
    return {address(url) for url in repo.strategy_urls()}


def can_be_evidence(url: str, strategies: set[str]) -> bool:
    """a strategy is never evidence of itself. a site's front page is news teasers and menus,
    which match every commitment a little"""
    parts = urlsplit(url)
    is_front_page = not parts.path.strip("/") and not parts.query
    return not is_front_page and address(url) not in strategies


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


def _safe_reason(exc: Exception) -> str:
    """why a search failed, in words anyone may see. an error's own text can hold the search
    server's address and password, so we keep only the engine names, the error type and the
    http status"""
    if isinstance(exc, SearchUnavailable):
        return str(exc)
    status = getattr(getattr(exc, "response", None), "status_code", None)
    return f"{type(exc).__name__} {status}" if status else type(exc).__name__
