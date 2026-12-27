"""the api on a throwaway database, offline"""

import psycopg
import pytest
from fastapi.testclient import TestClient

from paper_trail.domain.enums import CandidateType
from paper_trail.domain.models import (
    EvidenceItem,
    EvidenceLink,
    PolicyCandidate,
    SourceDocument,
)
from tests.logins import as_login


@pytest.fixture
def state(dsn, monkeypatch):
    """AppState on a throwaway database, same object the api serves (get_state is cached)"""
    # empty strings defeat .env loading (setdefault) and mark the
    # services unconfigured → fully offline
    # empty strings beat whatever a local .env says, tests never call a real model
    for var in ("LLM_BASE_URL", "LLM_MODEL", "EMBED_BASE_URL", "PUBLIC_URL",
                "ALTCHA_SECRET"):
        monkeypatch.setenv(var, "")
    monkeypatch.setenv("DATABASE_URL", dsn)
    # the profile lives in the db now, load the fixture before the app boots
    from paper_trail.repositories.policy import PolicyRepository
    from tests.profiles import HU
    PolicyRepository(dsn).put_language_profile("hu", HU.to_dict())
    monkeypatch.setenv("EMBED_MODEL", "hashing")
    monkeypatch.setenv("RERANKER", "none")
    monkeypatch.setenv("NER", "none")
    monkeypatch.setenv("SEARCH_PROVIDER", "fixture")
    from paper_trail.api.deps import get_state
    get_state.cache_clear()
    s = get_state()
    # never touch the network from tests
    s.evidence_svc.reader._fetch = lambda url, domains=None: None
    yield s
    get_state.cache_clear()


@pytest.fixture
def visitor(state):
    """somebody who isn't logged in"""
    from paper_trail.api.app import app
    return TestClient(app)


@pytest.fixture
def client(state):
    """a reviewer, logged in"""
    from paper_trail.api.app import app
    reviewer = TestClient(app)
    password = state.accounts.add("anna")
    assert reviewer.post("/api/login",
                         json={"name": "anna", "password": password}).status_code == 204
    return reviewer


@pytest.fixture
def match(state):
    """(the promise's id, the id of an undecided match on it)"""
    doc = state.policy.add_document(SourceDocument(title="S", publisher="P"))
    cand = state.policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.MEASURE, text="Fák",
        normalized_title="Fák ültetése", source_page=3, source_excerpt="500 fát ültetünk.",
        excerpt_on_page=True))
    com = state.review.accept_candidate(cand)
    ev = state.evidence.add_evidence(EvidenceItem(
        commitment_id=com, url="https://x.hu/a", title="A page"))
    return cand, state.evidence.add_link(EvidenceLink(
        commitment_id=com, evidence_id=ev, score=0.5))


def _decide(client, link, **body):
    return client.post(f"/api/links/{link}/decide", json=body)


@pytest.fixture
def decide(client):
    """a reviewer's click on a match"""
    return lambda link, **body: client.post(f"/api/links/{link}/decide", json=body)


@pytest.fixture
def read_only_dsn(dsn) -> str:
    """a login like the public demo's: it can select, and nothing else"""
    with psycopg.connect(dsn, autocommit=True) as conn:
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'test_reader'").fetchone():
            conn.execute("CREATE ROLE test_reader LOGIN PASSWORD 'test-only'")
        conn.execute("GRANT USAGE ON SCHEMA public TO test_reader")
        conn.execute("GRANT SELECT ON ALL TABLES IN SCHEMA public TO test_reader")
    return as_login(dsn, "test_reader")
