"""settings: env vars win, then a gitignored .env. every var is on the wiki (Reference)"""

from __future__ import annotations

from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .ml.embeddings import DEFAULT_EMBED_MODEL

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        # pydantic's errors quote what was read, keys and passwords included
        hide_input_in_errors=True,
    )

    environment: Literal["development", "test", "production"] = Field(
        default="development", validation_alias="APP_ENV")
    # postgres + pgvector, the only store. dev and tests use a throwaway container
    database_url: str = Field(validation_alias="DATABASE_URL")
    process_role: Literal["api", "worker"] = Field(
        default="api", validation_alias="PROCESS_ROLE")
    job_mode: Literal["internal", "external"] = Field(
        default="internal", validation_alias="JOB_MODE")
    parser: Literal["pypdf", "docling"] = Field(
        default="pypdf", validation_alias="PARSER")
    # who/where/when in passages: gliner on cpu (prod worker, `uv sync --extra ner`),
    # none = bare years only. none by default so a fresh `make setup` just works
    ner: Literal["gliner", "none"] = Field(default="none", validation_alias="NER")
    searxng_url: str | None = Field(default=None, validation_alias="SEARXNG_URL")
    rerank_base_url: str | None = Field(
        default=None, validation_alias="RERANK_BASE_URL")
    rerank_api_key: str | None = Field(
        default=None, validation_alias="RERANK_API_KEY")
    # TypeSafe's Jev judges how each found passage relates to its commitment; without a key the
    # evidence search's rules do. the key stays on the server: never sent to the browser
    typesafe_api_key: str | None = Field(default=None, validation_alias="TYPESAFE_API_KEY")
    judge_model: str = Field(default="jev-1.14.0", validation_alias="JUDGE_MODEL")
    model_ca_bundle: Path | None = Field(
        default=None, validation_alias="MODEL_CA_BUNDLE")
    max_fetch_workers: int = Field(default=2, ge=1, le=8,
                                   validation_alias="FETCH_WORKERS")
    enable_sitemaps: bool = Field(default=False, validation_alias="SITEMAPS")
    # keep a copy of every confirmed source on the Wayback Machine
    save_copies: bool = Field(default=True, validation_alias="SAVE_COPIES")
    document_dir: Path | None = Field(default=None, validation_alias="DOCUMENT_DIR")

    embed_model: str = Field(
        default=DEFAULT_EMBED_MODEL, validation_alias="EMBED_MODEL")
    # endpoint for openai:<model> embeddings
    embed_base_url: str | None = Field(
        default=None, validation_alias="EMBED_BASE_URL")
    embed_api_key: str | None = Field(
        default=None, validation_alias="EMBED_API_KEY")
    # "none" or anything else = the /rerank server at RERANK_BASE_URL
    reranker_model: str = Field(
        default="none", validation_alias="RERANKER")
    # model id the rerank server knows the cross-encoder by
    rerank_model: str = Field(
        default="BAAI/bge-reranker-v2-m3", validation_alias="RERANK_MODEL")
    rerank_candidates: int = Field(
        default=20, ge=1, le=20, validation_alias="RERANK_K")
    max_doc_chars: int = Field(
        default=4_000_000, validation_alias="MAX_DOC_CHARS")
    search_provider: str = Field(
        default="ddgs", validation_alias="SEARCH_PROVIDER")
    llm_base_url: str | None = Field(
        default=None, validation_alias="LLM_BASE_URL")
    llm_api_key: str | None = Field(
        default=None, validation_alias="LLM_API_KEY")
    llm_model: str = Field(
        default="", validation_alias="LLM_MODEL")
    # pages per llm call, small models want 1
    llm_window_pages: int = Field(
        default=4, ge=1, le=16, validation_alias="LLM_WINDOW")
    # calls in flight, match the model server's max-conc
    llm_concurrency: int = Field(
        default=1, ge=1, le=64, validation_alias="LLM_CONCURRENCY")
    # model file of a page prefilter (src/paper_trail/ml/models/); unset = read every page
    page_prefilter: Path | None = Field(default=None, validation_alias="PAGE_PREFILTER")
    # passages per /rerank call, a gpu box eats the whole top-k at once
    rerank_batch: int = Field(
        default=2, ge=1, le=20, validation_alias="RERANK_BATCH")
    fixture_dir: Path = PROJECT_ROOT / "data" / "fixtures"
    seed_dir: Path = PROJECT_ROOT / "data" / "source_documents"
    # seconds a cdn may cache GET /api responses. requests with the review key get a fresh
    # answer, except for the strategy's map. readers may see a decision this much later, and up
    # to ten times that where nobody has asked for a while. 0 = nothing is cached
    api_cache_seconds: int = Field(default=0, ge=0, validation_alias="API_CACHE_SECONDS")
    # the address readers know the site by, for the links in the feed and in shared previews.
    # unset = the address each request came in on
    public_url: str | None = Field(default=None, validation_alias="PUBLIC_URL")
    # the built review app (`npm run build` in frontend/); served at / when it exists
    frontend_dir: Path = Field(
        default=PROJECT_ROOT / "frontend" / "dist", validation_alias="FRONTEND_DIR")
    # fastembed defaults to $TMPDIR, macos wipes it and the model breaks
    model_cache: Path = Field(
        default=PROJECT_ROOT / "data" / "models",
        validation_alias="MODEL_CACHE")
    # cors for other clients, the ui is same-origin
    api_origins_raw: str = Field(
        default="",
        validation_alias="API_ORIGINS")
    baseline_year: int | None = Field(
        default=None, validation_alias="BASELINE_YEAR")
    language: str = Field(
        default="hu", validation_alias="SOURCE_LANGUAGE")
    allowed_domains_raw: str = Field(
        default="", validation_alias="ALLOWED_DOMAINS")
    deployment: str = Field(
        default="", validation_alias="DEPLOYMENT")
    review_key: str = Field(
        default="", validation_alias="REVIEW_KEY")
    # signs the puzzles that keep bots from sending readers' messages. unset = readers can't send
    altcha_secret: str = Field(default="", validation_alias="ALTCHA_SECRET")

    @field_validator("review_key")
    @classmethod
    def without_stray_spaces(cls, key: str) -> str:
        """a line break pasted along with the key would keep every reviewer out"""
        # nothing but spaces is a mistake: as an empty key it would let everybody in
        if key and not key.strip():
            raise ValueError("review_key holds only spaces")
        return key.strip()

    @model_validator(mode="after")
    def validate_runtime(self):
        for name in ("embed_base_url", "llm_base_url", "searxng_url", "rerank_base_url",
                     "public_url"):
            value = getattr(self, name)
            if value and (urlsplit(value).scheme not in ("http", "https")
                          or not urlsplit(value).hostname):
                raise ValueError(f"{name} must be an HTTP(S) address")
        if not self.database_url.startswith(("postgresql://", "postgres://")):
            raise ValueError("database_url must use PostgreSQL")
        if self.search_provider == "searxng" and not self.searxng_url:
            raise ValueError("searxng requires SEARXNG_URL")
        if self.reranker_model not in ("", "none", "off") and not self.rerank_base_url:
            raise ValueError("a reranker needs RERANK_BASE_URL")
        if self.altcha_secret and len(self.altcha_secret.strip()) < 32:
            raise ValueError("altcha_secret must have at least 32 characters")
        if self.altcha_secret and not self.review_key:
            raise ValueError("readers' messages need a review key, or nobody could read them")
        if self.environment == "production":
            if self.job_mode != "external":
                raise ValueError("production requires external job workers")
            if self.process_role == "api" and len(self.review_key.strip()) < 32:
                raise ValueError("production requires a review key of at least 32 characters")
            if not self.embed_base_url or not self.embed_model.startswith("openai:"):
                raise ValueError("production requires a configured local embedding endpoint")
        return self

    @property
    def allowed_domains(self) -> tuple[str, ...]:
        return tuple(d.strip().lower() for d in
                     self.allowed_domains_raw.split(",") if d.strip())

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_base_url and self.llm_model)

    @property
    def api_origins(self) -> list[str]:
        return [o.strip() for o in self.api_origins_raw.split(",")
                if o.strip()]


def load() -> Settings:
    return Settings()
