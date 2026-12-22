"""the public record over http: reading it, following it, and giving a reason for a correction"""

from urllib.parse import urlsplit, urlunsplit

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


def test_a_correction_shows_its_reason_on_the_promise(client, match):
    promise, link = match
    _decide(client, link, decision="accept", relationship="direct_implementation")
    _decide(client, link, decision="reject", reason="  It is another street.  ")
    body = client.get(f"/api/promises/{promise}/changes").json()
    assert [(c["kind"], c["correction"], c["reason"]) for c in body] == [
        ("evidence_withdrawn", True, "It is another street."), ("evidence_added", False, None)]
    assert body == client.get("/api/changes").json()
    assert body[0]["promise_id"] == promise
    # the id is the one the workspace links to
    assert client.get("/api/workspace").json()["rows"][0]["id"] == promise
    assert len(client.get("/api/changes", params={"limit": 1}).json()) == 1


def test_a_blank_reason_is_no_reason_and_a_long_one_is_refused(client, match):
    promise, link = match
    _decide(client, link, decision="accept", relationship="direct_implementation")
    assert _decide(client, link, decision="reject", reason="x" * 501).status_code == 422
    assert _decide(client, link, decision="reject", reason="   ").status_code == 200
    assert client.get(f"/api/promises/{promise}/changes").json()[0]["reason"] is None


def test_an_unknown_promise_is_a_404_and_a_new_one_has_an_empty_history(client, match):
    assert client.get("/api/promises/9999/changes").status_code == 404
    assert client.get(f"/api/promises/{match[0]}/changes").json() == []


def test_the_feed_links_to_the_public_address(client, state, match):
    promise, link = match
    _decide(client, link, decision="accept", relationship="direct_implementation")
    r = client.get("/api/feed.xml")
    assert r.headers["content-type"] == "application/atom+xml"
    assert f"http://testserver/promises/{promise}" in r.text
    state.settings.public_url = "https://site.example/"
    assert f"https://site.example/promises/{promise}" in client.get("/api/feed.xml").text


def _read_only(dsn):
    """a login like the public demo's: it can select, and nothing else"""
    with psycopg.connect(dsn, autocommit=True) as conn:
        if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = 'test_reader'").fetchone():
            conn.execute("CREATE ROLE test_reader LOGIN PASSWORD 'test-only'")
        conn.execute("GRANT USAGE ON SCHEMA public TO test_reader")
        conn.execute("GRANT SELECT ON ALL TABLES IN SCHEMA public TO test_reader")
    url = urlsplit(dsn)
    return urlunsplit(url._replace(netloc=f"test_reader:test-only@{url.hostname}:{url.port}"))


def test_a_login_that_can_only_read_serves_the_history(client, dsn, match, monkeypatch):
    from paper_trail.api.app import create_app
    from paper_trail.api.deps import get_state

    promise, link = match
    _decide(client, link, decision="accept", relationship="direct_implementation")
    monkeypatch.setenv("DATABASE_URL", _read_only(dsn))
    get_state.cache_clear()
    reader = TestClient(create_app())
    for path in ("/api/changes", f"/api/promises/{promise}/changes", "/api/feed.xml"):
        assert reader.get(path).status_code == 200, path
