"""evidence search: commitment -> official sources -> ranked links for a person

fixed pipeline, no agents: route -> web search + the sites' own record search +
registry -> fetch once -> chunk -> embed once -> hybrid top-k -> rerank -> read the
passage -> suggest
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Callable, Collection
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from decimal import Decimal
from urllib.parse import parse_qsl, urlencode, urlsplit

import requests

from ..domain.enums import EvidenceFlag, EvidencePolarity, Status
from ..domain.models import (
    BudgetRecord,
    Commitment,
    EvidenceItem,
    EvidenceLink,
    OfficialSource,
)
from ..domain.ranking import reciprocal_rank_fusion
from ..ml import entities, matching
from ..ml.accountability import PassageAuditor
from ..ml.embeddings import EmbeddingProvider
from ..ml.judge import JevJudge, Judgement, JudgeUnavailable, Source, worth_searching
from ..ml.lang import LanguageProfile
from ..ml.ner import NoNer
from ..ml.queries import frame_words, keyword_queries, stemmer_for
from ..ml.rerank import Reranker
from ..repositories.index import Passage, PostgresPageStore, PostgresVectorIndex
from ..repositories.store import EvidenceRepository
from ..sources import fetch as fetching
from ..sources.chunking import structure_chunks
from ..sources.fetch import FetchedPage
from ..sources.office import DoclingMissing, UnsupportedFormat
from ..sources.site_records import SiteRecords
from ..sources.web_search import SearchProvider, SearchUnavailable, allowed, host_of
from .gazetteer import PlaceResolver

TOP_K = 5
# the reranker's relevance (0-1) below which a passage isn't worth a reviewer's time. on the
# first jozsefvaros run, every match under 0.05 and nearly every one under 0.3 was unrelated
# (staff pages, sign-up forms, bylaws), and they were 2 of every 3 matches
MIN_RELEVANCE = 0.3
# characters (spaces aside) a passage needs to say anything. on the same run, the reranker gave
# 0.86-0.98 to a navigation menu, an empty pdf page and "Loading... Translator", all under 120;
# the shortest relevant passage had 265, and a short news item ("100 trees planted, 2 million
# forints, done") has ~150
MIN_PASSAGE_CHARS = 120
# records a site's own search may add per site: decisions, contracts, grants
RECORDS_PER_SITE = 8
_CHUNK = 2400  # bigger chunks won the evals
_CHUNK_STRIDE = _CHUNK - 400  # overlap so edge evidence doesn't get cut
# panic bound for corrupt input only, truncates + warns, real docs go in full
_DEFAULT_MAX_DOC_CHARS = 4_000_000

@dataclass
class _Run:
    """one find_evidence call: where progress goes, where warnings land. passed down
    explicitly, the service is shared by parallel jobs"""
    say: Callable[[str], None] = lambda _msg: None
    warnings: list[str] = field(default_factory=list)
    # whether any source answered: a search engine that found no pages, or a page that could be
    # read. a run where none did found nothing because it couldn't look, which isn't
    # "nothing found"
    answered: bool = False


def _substance(passage: str) -> int:
    """how much a passage says: its characters, whitespace aside"""
    return len("".join(passage.split()))


def _address(url: str) -> str:
    """host, path and query: the same file whatever its ?ver= cache buster, while ?p=10 and
    ?p=20 stay two pages"""
    parts = urlsplit(url)
    query = urlencode(sorted((k, v) for k, v in parse_qsl(parts.query) if k != "ver"))
    where = f"{host_of(url)}{parts.path.rstrip('/')}"
    return f"{where}?{query}" if query else where


def _front_page(url: str) -> bool:
    """a site's home page: news teasers and menus, which match every commitment a little"""
    parts = urlsplit(url)
    return not parts.path.strip("/") and not parts.query


def _key(commitment: Commitment) -> str:
    """full sentences find nothing on site: search, ~10 words + the code"""
    return " ".join(commitment.title.split()[:10] + [commitment.code or ""]).strip()


class EvidenceService:
    def __init__(
            self,
            repo: EvidenceRepository,
            search: SearchProvider,
            embedder: EmbeddingProvider,
            fetcher=None,
            reranker: Reranker | None = None,
            candidates: int = 20,
            max_doc_chars: int = _DEFAULT_MAX_DOC_CHARS,
            page_store: PostgresPageStore | None = None,
            vector_index: PostgresVectorIndex | None = None,
            baseline_year: int | None = None,
            profile: LanguageProfile | None = None,
            allowed_domains: tuple[str, ...] = (),
            crawler=None,
            max_fetch_workers: int = 2,
            parser=None,
            ner=None,
            records: SiteRecords | None = None,
            judge: JevJudge | None = None,
    ):
        self._records = records
        self._judge = judge
        self._crawler = crawler
        self._fetch_workers = max(1, max_fetch_workers)  # scripts skip the settings bound
        self._repo = repo
        self._search = search
        self._embed = embedder
        self._fetch = fetcher or (lambda url, domains, may=None: fetching.fetch(
            url, domains, parser=parser, may=may))
        self._reranker = reranker
        self._candidates = candidates
        self._max_doc_chars = max_doc_chars
        self._baseline_year = baseline_year
        # locale cues all live in lang.py
        self._profile = profile or LanguageProfile.empty()
        # site search's word stem, built once: frame_words caches by it
        self._stem = stemmer_for(self._profile.search_stem, self._profile.stemmer)
        self._auditor = PassageAuditor(self._profile)
        self._places = PlaceResolver(repo, self._auditor)
        # bootstrap passes gliner, bare years otherwise
        self._ner = ner or NoNer()
        self._extra_domains = {d.lower() for d in allowed_domains}
        # page text + chunk vectors live next to the evidence, same database
        self._pages = page_store or PostgresPageStore(repo.dsn)
        self._index = vector_index or PostgresVectorIndex(
            repo.dsn, ts_config=self._profile.ts_config)

    def find_evidence(
            self,
            commitment: Commitment,
            progress=None,
            warnings: list[str] | None = None,
    ) -> list[EvidenceLink]:
        """run the search for one commitment. progress(msg) fires per stage so a cold run
        doesn't look frozen, warnings collect what the reviewer should know"""
        run = _Run(progress or (lambda _msg: None), [] if warnings is None else warnings)
        if not worth_searching(self._checkable(commitment, run)):
            run.warnings.append("Jev reads this as a goal, a theme or a heading, not something "
                                "the municipality would do, so it wasn't searched.")
            return []
        links = self._discover(commitment, run)
        if run.answered:
            # searched, even when nothing relevant turned up: that is an answer too
            self._repo.mark_searched(commitment.id)
        else:
            run.warnings.append("No source could be read, so this commitment stays in To search "
                                "to be tried again.")
        return links

    def _quote(self, commitment: Commitment) -> str:
        """what the judge reads as the commitment: the strategy's own words, as measured. the
        summary is the extractor's paraphrase, at times in english, and it makes a heading
        ("A1.2. Közös zöld-értékünk") sound like an action"""
        return self._repo.strategy_quote(commitment.id) or commitment.summary

    def _checkable(self, commitment: Commitment, run: _Run) -> float | None:
        """asked once, kept with the commitment; unknown without a judge or when it can't be
        asked, and an unknown commitment is searched"""
        if commitment.checkable is not None or self._judge is None:
            return commitment.checkable
        try:
            checkable = self._judge.checkable(commitment.title, self._quote(commitment))
        except JudgeUnavailable as exc:
            run.warnings.append(f"The judge couldn't be asked whether this can be checked "
                                f"({exc}); it was searched anyway.")
            return None
        self._repo.set_checkable(commitment.id, checkable)
        return checkable

    def crawl(self, commitment: Commitment, run: _Run) -> None:
        """add the documents the sites' sitemaps list to the registry, when a crawler is on"""
        if self._crawler is None:
            return
        _, domains, _, _ = self._sources(commitment)
        try:
            for source in self._crawler.discover(domains):
                self._repo.upsert_official_source(source)
        except Exception as exc:
            run.warnings.append(f"Source discovery failed ({type(exc).__name__})")

    def find_passages(self, commitment: Commitment, run: _Run) -> list[Passage]:
        """the passages worth a reviewer's time, best first; nothing is recorded as a match"""
        registry, domains, routed, owner_term = self._sources(commitment)
        if not domains:
            run.warnings.append("No evidence sources configured — the official_sources registry "
                                "is empty and ALLOWED_DOMAINS is unset.")
        urls = self._collect_urls(commitment, registry, domains, routed, owner_term, run)
        run.say(f"Found {len(urls)} official pages to check — reading them…")
        # fetching is pure io, go parallel so one slow server doesn't stall everything
        with ThreadPoolExecutor(max_workers=self._fetch_workers) as pool:
            pages = [
                p for p in pool.map(
                    lambda u: self._fetch_page(u, registry, domains),
                    urls) if p
            ]
        if len(pages) < len(urls):
            run.warnings.append(f"{len(urls) - len(pages)} of the {len(urls)} pages found couldn't "
                                "be read, so this search may have missed something.")
        # pages were found but none could be read: no answer, even if the search engine was up
        run.answered = bool(pages) or (run.answered and not urls)
        run.say(f"Read {len(pages)} pages — indexing their text…")

        ranked = self._rank(commitment, pages, domains, run)[:TOP_K]
        # the corpus answers too, when the web didn't
        run.answered = run.answered or bool(ranked)
        # the floor reads a 0-1 relevance, what rerank servers send by default; raw scores from
        # one configured otherwise would drop relevant passages, so then nothing is dropped
        if not all(p.relevance is None or 0.0 <= p.relevance <= 1.0 for p in ranked):
            run.warnings.append("The reranker's scores aren't 0-1 relevance, so weak matches "
                                "weren't filtered out.")
            return ranked
        return [p for p in ranked if p.relevance is None or p.relevance >= MIN_RELEVANCE]

    def _discover(self, commitment: Commitment, run: _Run) -> list[EvidenceLink]:
        run.say("Finding official sources…")
        self.crawl(commitment, run)
        # a source a reviewer already decided on: hands off
        kept = [p for p in self.find_passages(commitment, run)
                if self._repo.reviewed_evidence_id(commitment.id, p.page.url) is None]
        registry, _, _, _ = self._sources(commitment)
        self._places.refresh()
        judgements = self._judged(commitment, kept, registry, run)
        # one clearly about something else isn't worth a reviewer's time
        return [self._record(commitment, passage, registry, judgement)
                for passage, judgement in zip(kept, judgements, strict=True)
                if judgement is None or not judgement.unrelated]

    def _judged(self, commitment: Commitment, kept: list[Passage], registry: list[OfficialSource],
                run: _Run) -> list[Judgement | None]:
        """the judge's reading of each kept passage, all in one request; Nones without a judge,
        or when it can't be asked (the rules decide then, and the search says so)"""
        if self._judge is None or not kept:
            return [None] * len(kept)
        sources = [Source(p.page.title, self._publisher(p.page.url, registry),
                          str(p.page.published_on or ""), p.text) for p in kept]
        try:
            return list(self._judge.judge(commitment.title, self._quote(commitment), sources))
        except JudgeUnavailable as exc:
            run.warnings.append(f"The judge couldn't be asked ({exc}); the rules suggested "
                                "the relationship.")
            return [None] * len(kept)

    def _record(self, commitment: Commitment, passage: Passage, registry: list[OfficialSource],
                judgement: Judgement | None) -> EvidenceLink:
        """one matched passage -> evidence row, money, artifacts, suggested link

        all of it reads the matched excerpt, a 100-page report has every cue somewhere
        """
        page, snippet, sim, relevance = passage
        ev = self._evidence(commitment, page, snippet, registry)
        mentions = self._relevant_money(snippet)
        stale = self._predates_strategy(page)
        ev.status_hint, ev.status_excerpt = self._status(page, snippet, ev, mentions, stale)
        ev.id = self._repo.add_evidence(ev)
        artifacts = [self._repo.link_artifact(pid, ev.id, ev.polarity)
                     for pid in ev.procurement_ids]
        for mention in mentions:
            self._repo.add_budget(BudgetRecord(
                evidence_id=ev.id,
                kind=mention.kind,
                amount_huf=mention.amount_huf,
                currency=mention.currency, amount_native=mention.amount_native,
                amount_raw=mention.amount_raw,
                fiscal_year=mention.year,
                description=mention.sentence,
                source_url=page.url,
            ))
        features = matching.compute_features(commitment, ev, sim, self._profile, self._ner)
        has_budget = bool(self._repo.budgets_for_evidence(ev.id))
        if judgement is not None:
            rel, reasons = judgement.relationship(has_budget), judgement.reasons()
        else:
            rel, reasons = matching.suggest_relationship(features, has_budget)
        rel, reasons = self._audited_hint(ev, artifacts, rel, reasons)
        if relevance is not None:
            reasons.append(f"relevance {relevance:.2f} by the reranker")
        if stale:
            reasons.append(
                f"published {page.published_on.year} — predates the "
                "strategy, so it can only be context")
        link = EvidenceLink(
            commitment_id=commitment.id,
            evidence_id=ev.id,
            features=features,
            score=matching.score(features),
            suggested_relationship=rel,
            reasons=reasons,
        )
        link.id = self._repo.add_link(link)
        return link

    def _evidence(self, commitment: Commitment, page: FetchedPage, snippet: str,
                  registry: list[OfficialSource]) -> EvidenceItem:
        """entities, places and audit cues, passage only"""
        found = self._ner.find(snippet)
        streets = found.places
        audit = self._auditor.audit(snippet)
        return EvidenceItem(
            commitment_id=commitment.id,
            url=page.url,
            title=page.title,
            publisher=self._publisher(page.url, registry),
            published_on=page.published_on,
            snippet=snippet,
            organisations=list(dict.fromkeys(found.orgs)),
            locations=list(dict.fromkeys(
                streets + self._places.resolve(snippet, page.url, streets))),
            dates_mentioned=list(dict.fromkeys(found.dates)),
            polarity=audit.polarity,
            flags=audit.flags,
            procurement_ids=audit.procurement_ids,
            parcels=audit.parcels,
        )

    def _status(self, page: FetchedPage, snippet: str, ev: EvidenceItem, mentions: list,
                stale: bool) -> tuple[Status, str | None]:
        if stale:
            return Status.BACKGROUND, None
        if ev.polarity == EvidencePolarity.TERMINATION:
            # "works started ... then the contract got cancelled" isn't progress
            return Status.UNKNOWN, None
        is_report = entities.is_report_doc(page.url, page.title, self._profile)
        return entities.classify_status(snippet, self._profile, is_report=is_report,
                                        has_money=bool(mentions))

    def _audited_hint(self, ev: EvidenceItem, artifacts: list, rel, reasons: list[str]):
        """amendments, cancellations and maintenance-only talk cap the auto hint"""
        flags = self._auditor.effective_flags(ev, artifacts)
        if ev.polarity != EvidencePolarity.AFFIRMATIVE:
            reasons.append(f"the passage reports a {ev.polarity.value}, not progress")
            if EvidenceFlag.REGRESSION_WARNING not in flags:
                flags.append(EvidenceFlag.REGRESSION_WARNING)
        return self._auditor.cap(rel, reasons, flags)

    def _sources(self, commitment: Commitment):
        """registry rows for this commitment: the municipality's own + the asset owner's,
        a district-only search makes fake gaps for a water main.
        gives (rows, allowed domains, owner-only domains, owner name)
        """
        owner = commitment.asset_owner_jurisdiction
        rows = [s for s in self._repo.official_sources() if s.jurisdiction in (None, owner)]
        general = self._allowed([s for s in rows if s.jurisdiction is None])
        routed = self._allowed([s for s in rows if s.jurisdiction == owner]) - general
        term = next((s.publisher for s in rows if s.jurisdiction == owner and s.publisher), "")
        return rows, general | routed, routed, term

    def _allowed(self, registry: list[OfficialSource]) -> set[str]:
        """ssrf allowlist = configured domains + every registry host"""
        # hostname, not netloc: "x.hu:8443" would never match a fetched url's host
        return self._extra_domains | {h for d in registry if (h := host_of(d.url))}

    def _collect_urls(self, commitment: Commitment,
                      registry: list[OfficialSource],
                      domains: set[str], routed: set[str] = frozenset(),
                      owner_term: str = "", run: _Run | None = None) -> list[str]:
        run = run or _Run()
        urls: list[str] = []
        query = _key(commitment)
        keywords = []
        if self._records is not None:
            stop = self._profile.title_stopwords
            frame = frame_words(tuple(self._repo.strategy_titles()), frozenset(stop), self._stem)
            keywords = keyword_queries(commitment.title, stop, frame, self._stem)
        for domain in sorted(domains):
            # owner's name narrows a big utility/city site down to the right asset
            q = f"{query} {owner_term}".strip() if domain in routed else query
            try:
                hits = self._search.search(f"site:{domain} {q}", max_results=TOP_K)
                run.answered = True
            except Exception as exc:  # this site goes unsearched; the others still count
                run.warnings.append(f"The web search of {domain} failed ({_safe_reason(exc)}); "
                                    "it wasn't searched.")
                hits = []
            urls.extend(h.url for h in hits)
            # the site's own record search reaches what a web search engine never indexed
            if keywords:
                try:
                    found = self._records.search(domain, keywords, RECORDS_PER_SITE)
                except requests.RequestException as exc:
                    run.warnings.append(f"{domain}'s own record search couldn't be reached "
                                        f"({type(exc).__name__}); its decisions weren't searched.")
                    continue
                # a site without the api asked nothing, which answers nothing
                run.answered = run.answered or found.asked > found.failed
                if found.failed:
                    run.warnings.append(f"{found.failed} of {found.asked} record searches on "
                                        f"{domain} failed; some of its decisions weren't searched.")
                urls.extend(h.url for h in found.hits)
        urls.extend(d.url for d in registry)
        # dedupe, keep order, allowlist only. a site's front page is never evidence of anything,
        # and a strategy under audit is never evidence of itself
        strategies = {_address(u) for u in self._repo.strategy_urls()}
        return [u for u in dict.fromkeys(u.split("#")[0] for u in urls)
                if allowed(u, domains) and not _front_page(u) and _address(u) not in strategies]

    def _fetch_page(self, url: str, registry: list[OfficialSource],
                    domains: set[str]) -> FetchedPage | None:
        """fetch once, the page store caches text/title/date"""
        cached = self._pages.get(url)
        if cached is not None:
            return cached
        try:
            page = self._fetch(url, domains)
        except (UnsupportedFormat, DoclingMissing):  # a document we can't read is no page
            return None
        if page is None:
            return None
        page = FetchedPage(url, self._better_title(url, page.title, registry),
                           page.text, page.published_on)
        self._pages.put(page)
        return page

    @staticmethod
    def _better_title(url: str, fetched: str,
                      registry: list[OfficialSource]) -> str:
        """registry docs have real titles, downloads are often just a filename"""
        if fetched == url or _FILENAME_RE.search(fetched):
            for d in registry:
                if d.url.split("?")[0] == url.split("?")[0]:
                    return d.title
        return fetched

    def _predates_strategy(self, page: FetchedPage) -> bool:
        """older than the strategy: fine as context, its 'done' talk isn't progress"""
        return (self._baseline_year is not None
                and page.published_on is not None
                and page.published_on.year < self._baseline_year)

    @staticmethod
    def _publisher(url: str, registry: list[OfficialSource]) -> str:
        """publisher from the registry, unknown hosts get their hostname, never a guess"""
        host = host_of(url)
        for d in registry:
            shost = host_of(d.url)
            if shost and (host == shost or host.endswith("." + shost)
                          or shost.endswith("." + host)):
                return d.publisher or host
        return host

    def _relevant_money(self, snippet: str) -> list:
        """money from the matched excerpt: explicit currency, sane amount, deduped"""
        found = {}
        for m in entities.extract_money(snippet, self._profile):
            if m.kind is None or m.amount_native is None:
                continue
            if (m.currency == self._profile.currency
                    and Decimal(m.amount_native) < self._profile.min_amount):
                continue
            found.setdefault((m.currency, m.amount_native, m.kind), m)
        return list(found.values())

    @property
    def baseline_year(self) -> int | None:
        """the strategy's year: evidence from before it can only be context"""
        return self._baseline_year

    def read(self, url: str, domains: Collection[str],
             may: Callable[[str], bool] | None = None) -> FetchedPage | None:
        """one page, fetched now with this service's parser (not the page cache), so an html
        page comes with the documents it links. `may(url)` is asked before any further request
        the page leads to"""
        return self._fetch(url, domains, may=may)

    def _index_page(self, page: FetchedPage, run: _Run) -> None:
        self.index_page(page, run.warnings.append)

    def index_page(self, page: FetchedPage, warn: Callable[[str], None]) -> int:
        """store a page and chunk + embed it once per (page, model): re-runs never re-embed.
        truncation warns. how many chunks it has; also how the corpus indexes what it reads"""
        if len(page.text) > self._max_doc_chars:
            warn(f"{page.title or page.url} is larger than the safety limit "
                 f"({self._max_doc_chars:,} chars), only the first part was searched.")
        model = self._embed.model_name
        if self._index.has(page, model, _CHUNK):
            return 0
        chunks = structure_chunks(page.text[:self._max_doc_chars], _CHUNK,
                                  _CHUNK - _CHUNK_STRIDE, warn)
        if chunks:
            self._pages.put(page)  # vectors hang off the stored page
            vectors = self._embed.embed(chunks)
            self._index.put(page, model, _CHUNK, list(zip(chunks, vectors, strict=True)))
        return len(chunks)

    def _rank(self, commitment: Commitment, pages: list[FetchedPage], domains: set[str],
              run: _Run) -> list[Passage]:
        """all chunks -> hybrid top-k, from the fetched pages and from the sites' corpus ->
        rerank -> best per doc"""
        query_text = " ".join(
            [commitment.title, commitment.summary, commitment.code or ""]
        )
        q = self._embed.embed([query_text])[0]

        for i, page in enumerate(pages):
            run.say(f"Indexing page {i + 1}/{len(pages)} — {page.title[:60]}")
            self._index_page(page, run)
        fetched = self._index.match(
            q, query_text, self._embed.model_name, _CHUNK, pages,
            self._candidates)
        corpus = self._from_corpus(q, query_text, domains, {(p.page.url, p.text) for p in fetched})
        # one list, no longer than either: fused by rank, so the reranker's load stays bounded
        # and, without a reranker, the corpus's best still beats the fetched pages' weakest
        both = fetched + corpus
        fused = reciprocal_rank_fusion([range(len(fetched)), range(len(fetched), len(both))])
        top = [both[i] for i in sorted(fused, key=lambda i: (-fused[i], i))[:self._candidates]]
        # a passage with next to no text (a menu, a cookie banner, "Loading...") says nothing,
        # yet the reranker can score it near 1: it never reaches the ranking
        top = [p for p in top if _substance(p.text) >= MIN_PASSAGE_CHARS]

        run.say("Ranking the best candidates…")
        ranked = top
        if self._reranker is None:
            run.warnings.append("Ranked by text similarity only — no reranker is loaded.")
        elif top:
            # reranker can 429 or time out, retrieval order beats losing the job
            try:
                ce = self._reranker.score(query_text, [p.text for p in top])
            except Exception as exc:
                run.warnings.append(f"Reranker failed ({type(exc).__name__}), "
                                    "ranked by text similarity only.")
            else:
                ranked = sorted((p._replace(relevance=float(s))
                                 for s, p in zip(ce, top, strict=True)),
                                key=lambda p: p.relevance, reverse=True)

        # best chunk per doc, drop near-dupes so broad reports don't crowd out
        # the specific ones
        seen, out = set(), []
        seen_texts: set[str] = set()
        kept_titles: list[set[str]] = []
        stop = self._profile.title_stopwords
        for passage in ranked:
            page = passage.page
            if page.url in seen:
                continue
            text_key = hashlib.sha256(page.text.encode()).hexdigest()[:16]
            if text_key in seen_texts:
                continue
            title_tokens = _title_tokens(page.title, stop)
            if any(_titles_same_doc(title_tokens, t)
                   for t in kept_titles):
                continue
            seen.add(page.url)
            seen_texts.add(text_key)
            kept_titles.append(title_tokens)
            out.append(passage)
        return out

    def _from_corpus(self, query: list[float], query_text: str, domains: set[str],
                     seen: set[tuple[str, str]]) -> list[Passage]:
        """passages from the corpus the sites were read into ahead of time, beyond the pages
        fetched for this search. the rules for fetched pages hold: a front page is never
        evidence, and a strategy under audit is never evidence of itself"""
        strategies = {_address(u) for u in self._repo.strategy_urls()}
        return [p for p in self._index.match_corpus(query, query_text, self._embed.model_name,
                                                    domains, self._candidates)
                if (p.page.url, p.text) not in seen and not _front_page(p.page.url)
                and _address(p.page.url) not in strategies]


# a "title" that's just a filename
_FILENAME_RE = re.compile(
    r"\.(pdf|docx?|xlsx?|pptx?|odt|ods|rtf|csv|txt|zip)$", re.I)


def _title_tokens(title: str, stopwords) -> set[str]:
    return {t for t in re.sub(r"[\W_]+", " ", title.lower()).split()
            if t not in stopwords and len(t) > 1}


def _titles_same_doc(a: set[str], b: set[str]) -> bool:
    """same title + period = same doc at two urls, different years = keep both"""
    if not a or not b:
        return False
    ya, yb = {t for t in a if t.isdigit()}, {t for t in b if t.isdigit()}
    if ya != yb:
        return False
    return len(a & b) / len(a | b) >= 0.8


def _safe_reason(exc: Exception) -> str:
    """why a search failed, fit for a job result anyone can read: an exception's own text can
    carry the search server's address and its credentials, so only the engine names, the error
    type and an http status are kept"""
    if isinstance(exc, SearchUnavailable):
        return str(exc)
    status = getattr(getattr(exc, "response", None), "status_code", None)
    return f"{type(exc).__name__} {status}" if status else type(exc).__name__
