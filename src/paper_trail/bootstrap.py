"""wires one AppState from settings, used by the api, scripts and tests"""

from __future__ import annotations

import logging
import os
import re
from dataclasses import dataclass

from .ml.embeddings import get_provider
from .ml.extraction import get_extractor
from .ml.judge import get_judge
from .ml.lang import LanguageProfile
from .ml.ner import get_ner
from .ml.prefilter import PagePrefilter, PrefilteredExtractor
from .ml.rerank import get_reranker
from .repositories.accounts import AccountRepository
from .repositories.corpus import CorpusRepository
from .repositories.evidence import EvidenceRepository
from .repositories.index import PostgresPageStore, PostgresVectorIndex
from .repositories.policy import PolicyRepository
from .repositories.reader_messages import ReaderMessageRepository
from .services.accounts import AccountService
from .services.changes_service import ChangesService
from .services.corpus_service import CorpusService
from .services.evidence_service import EvidenceService
from .services.ingestion_service import IngestionService
from .services.metrics_service import MetricsService
from .services.reader_links import ReaderLinkService
from .services.reader_messages import ReaderMessageService
from .services.review_service import ReviewService
from .services.source_copies import SourceCopier
from .settings import Settings, load
from .sources.archive import WaybackArchive
from .sources.document_store import DocumentStore
from .sources.parsers import DoclingDocumentParser, FallbackDocumentParser, PypdfDocumentParser
from .sources.site_records import SiteRecords
from .sources.sitemaps import SitemapCrawler
from .sources.web_search import get_search_provider

log = logging.getLogger(__name__)


@dataclass
class AppState:
    settings: Settings
    policy: PolicyRepository
    evidence: EvidenceRepository
    review: ReviewService
    ingestion: IngestionService
    evidence_svc: EvidenceService
    corpus: CorpusService
    copier: SourceCopier
    metrics: MetricsService
    changes: ChangesService
    reader_messages: ReaderMessageService
    reader_links: ReaderLinkService
    accounts: AccountService
    docs: DocumentStore
    profile: LanguageProfile


def _baseline_year(settings: Settings, policy) -> int | None:
    """strategy year: BASELINE_YEAR, else the earliest /YYYY/MM/ in a doc url"""
    if settings.baseline_year:
        return settings.baseline_year
    years = [
        int(m.group(1))
        for d in policy.documents()
        if (m := re.search(r"/(20\d{2})/\d{2}/", d.url or ""))
    ]
    return min(years) if years else None


def load_profile(policy: PolicyRepository, code: str) -> LanguageProfile:
    """the language profile lives in the db, an empty one just means the rules find nothing"""
    data = policy.language_profile(code)
    if data is None:
        log.warning("no language profile %r in the db, rules will find nothing. "
                    "import one: python -m paper_trail.maintenance profile import FILE", code)
        return LanguageProfile.empty(code)
    return LanguageProfile.from_dict(data)


def build_state(settings: Settings | None = None) -> AppState:
    settings = settings or load()
    if settings.model_ca_bundle:
        # .env values don't reach os.environ on their own, ModelClient reads it there
        os.environ.setdefault("MODEL_CA_BUNDLE", str(settings.model_ca_bundle))
    policy = PolicyRepository(settings.database_url)
    evidence = EvidenceRepository(settings.database_url)
    profile = load_profile(policy, settings.language)
    docs = DocumentStore(settings.document_dir or settings.seed_dir)
    page_store = PostgresPageStore(settings.database_url)
    vector_index = PostgresVectorIndex(settings.database_url, ts_config=profile.ts_config)

    parser = PypdfDocumentParser()
    if settings.parser == "docling":
        artifact_dir = (settings.document_dir or settings.seed_dir) / "parsed"
        parser = FallbackDocumentParser(
            DoclingDocumentParser(artifact_dir=artifact_dir),
            parser)
    crawler = SitemapCrawler() if settings.enable_sitemaps else None

    embedder = get_provider(settings.embed_model, settings.embed_base_url,
                            settings.embed_api_key, str(settings.model_cache))
    extractor = get_extractor(settings.llm_base_url, settings.llm_api_key, settings.llm_model,
                              profile, settings.llm_window_pages, settings.llm_concurrency)
    if settings.page_prefilter and settings.llm_configured:
        extractor = PrefilteredExtractor(
            extractor, PagePrefilter.load(settings.page_prefilter, language=profile.code))
    search = get_search_provider(settings.search_provider, settings.fixture_dir,
                                 settings.searxng_url or "", settings.allowed_domains)
    reranker = get_reranker(settings.reranker_model, settings.rerank_base_url,
                            settings.rerank_api_key, settings.rerank_model, settings.rerank_batch)
    evidence_svc = EvidenceService(
        evidence, search, embedder,
        page_store=page_store,
        vector_index=vector_index,
        reranker=reranker,
        crawler=crawler,
        max_fetch_workers=settings.max_fetch_workers, parser=parser,
        candidates=settings.rerank_candidates,
        max_doc_chars=settings.max_doc_chars,
        baseline_year=_baseline_year(settings, policy),
        profile=profile,
        allowed_domains=settings.allowed_domains,
        ner=get_ner(settings.ner, str(settings.model_cache)),
        records=SiteRecords(profile.record_types),
        judge=get_judge(settings.typesafe_api_key, settings.judge_model),
    )
    messages = ReaderMessageRepository(settings.database_url)
    return AppState(
        settings=settings,
        policy=policy,
        evidence=evidence,
        review=ReviewService(policy, evidence, profile),
        ingestion=IngestionService(policy, extractor, parser=parser),
        evidence_svc=evidence_svc,
        corpus=CorpusService(CorpusRepository(settings.database_url), evidence_svc.reader),
        copier=SourceCopier(evidence, WaybackArchive(parser)),
        metrics=MetricsService(policy, evidence, profile),
        changes=ChangesService(policy, evidence),
        reader_messages=ReaderMessageService(messages, policy, settings.altcha_secret),
        reader_links=ReaderLinkService(messages, policy, evidence, evidence_svc.finder,
                                       evidence_svc.recorder, profile),
        accounts=AccountService(AccountRepository(settings.database_url)),
        docs=docs,
        profile=profile,
    )
