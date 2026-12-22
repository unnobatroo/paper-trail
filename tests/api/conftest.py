"""the api on a throwaway database, offline"""

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def state(dsn, monkeypatch):
    """AppState on a throwaway database, same object the api serves (get_state is cached)"""
    # empty strings defeat .env loading (setdefault) and mark the
    # services unconfigured → fully offline
    # empty strings beat whatever a local .env says, tests never call a real model
    for var in ("LLM_BASE_URL", "LLM_MODEL", "EMBED_BASE_URL"):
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
def client(state):
    from paper_trail.api.app import app
    return TestClient(app)
