"""api smoke tests, offline: throwaway postgres, hashing embeddings, fixture search, stub fetcher"""

import json
import time
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from paper_trail.sources.fetch import FetchedPage

EVIDENCE_URL = "https://rev8.hu/utcafasitas/"
EVIDENCE_TEXT = (
        "Utcafásítás Józsefvárosban. A RÉV8 Zrt. 2024-ben mintegy 100 fa "
        "ültetését tervezi. A programra 2 000 000 Ft költségkeret áll "
        "rendelkezésre. A munkák elkészültek. " * 5
)


def test_health_and_meta(client):
    assert client.get("/healthz").json() == {"ok": True}
    meta = client.get("/api/meta").json()
    assert meta["storage"] == "postgres"
    assert meta["embed_model"] == "hashing"


def test_candidate_review_flow(client, state):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import (
        PolicyCandidate,
        SourceDocument,
    )
    doc_id = state.policy.add_document(
        SourceDocument(title="t", publisher="p"))
    cand_id = state.policy.add_candidate(PolicyCandidate(
        document_id=doc_id, suggested_type=CandidateType.MEASURE,
        text="Utcai fák ültetése", normalized_title="Utcafásítás",
        source_page=1, source_excerpt="…fák ültetése…", excerpt_on_page=True))

    assert len(client.get("/api/candidates?status=unreviewed").json()) == 1
    r = client.post(f"/api/candidates/{cand_id}/accept", json={})
    assert r.status_code == 200
    coms = client.get("/api/commitments").json()
    assert len(coms) == 1 and coms[0]["title"] == "Utcafásítás"
    # the trail shows the commitment with its gaps, pre-evidence
    trail = client.get("/api/trail").json()
    assert trail[0]["gaps"]


def test_find_evidence_job_and_link_review(client, state):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import Commitment, OfficialSource
    # sources are data, register the url in the db
    # migration 005 seeds it in Postgres
    state.evidence.upsert_official_source(OfficialSource(url=EVIDENCE_URL))
    # page's already in the file store, no fetch
    state.evidence_svc.reader._pages.put(FetchedPage(
        url=EVIDENCE_URL, title="Utcafásítás", text=EVIDENCE_TEXT))
    cid = state.policy.add_commitment(Commitment(
        kind=CandidateType.MEASURE, title="Utcafásítás"))

    r = client.post(f"/api/commitments/{cid}/find-evidence")
    assert r.status_code == 202
    job_id = r.json()["id"]
    for _ in range(100):
        job = client.get(f"/api/jobs/{job_id}").json()
        if job["status"] in ("done", "failed"):
            break
        time.sleep(0.05)
    assert job["status"] == "done", job
    assert job["result"]["links"] >= 1

    views = client.get("/api/links").json()
    assert views and views[0]["evidence"]["url"] == EVIDENCE_URL
    link_id = views[0]["link"]["id"]
    r = client.post(f"/api/links/{link_id}/decide",
                    json={"decision": "accept",
                          "relationship": "direct_implementation"})
    assert r.json() == {"ok": True}
    row = client.get("/api/trail").json()[0]
    assert row["evidence"]
    # the date of the decision comes with the source, for "what changed since"
    [confirmed_at] = row["confirmed_at"]
    assert confirmed_at is not None


@pytest.fixture
def unreviewed_link(state):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import Commitment, EvidenceItem, EvidenceLink
    cid = state.policy.add_commitment(Commitment(kind=CandidateType.MEASURE, title="Fák"))
    ev = state.evidence.add_evidence(EvidenceItem(commitment_id=cid, url=EVIDENCE_URL, title="t"))
    return state.evidence.link(state.evidence.add_link(EvidenceLink(commitment_id=cid,
                                                                    evidence_id=ev)))


@pytest.mark.parametrize(("path", "body"), [
    ("/api/links/{id}/decide", lambda _id: {"decision": "accept"}),
    ("/api/links/bulk", lambda id: {"accept": [id]}),
])
def test_accepting_a_link_queues_a_copy_and_survives_a_broken_queue(
        client, state, unreviewed_link, monkeypatch, path, body):
    from paper_trail.api import deps
    queued = []

    class BrokenQueue:
        def submit(self, kind, payload):
            queued.append((kind, payload))
            raise RuntimeError("the queue is down")

    monkeypatch.setattr(state.settings, "save_copies", True)
    monkeypatch.setattr(deps, "get_jobs", BrokenQueue)
    link = unreviewed_link
    assert client.post(path.format(id=link.id), json=body(link.id)).status_code == 200
    assert queued == [("save_copy", {"evidence_id": link.evidence_id})]
    assert client.get(f"/api/links/{link.id}").json()["link"]["review_status"] == "accepted"


def test_a_link_comes_with_its_saved_copy(client, state, unreviewed_link):
    from datetime import UTC, datetime

    from paper_trail.domain.models import SourceCopy
    [view] = client.get("/api/links").json()
    assert view["saved_copy"] is None
    copy = {"url": f"https://web.archive.org/web/20260102030405/{EVIDENCE_URL}",
            "captured_at": "2026-01-02T03:04:05Z", "has_quote": True}
    state.evidence.put_source_copy(unreviewed_link.evidence_id, SourceCopy(
        **{**copy, "captured_at": datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)}))
    [view] = client.get("/api/links").json()
    saved = view["saved_copy"]
    assert datetime.fromisoformat(saved.pop("captured_at")) == datetime(2026, 1, 2, 3, 4, 5,
                                                                        tzinfo=UTC)
    assert saved == {"url": copy["url"], "has_quote": True}

    # and once confirmed, the public trail shows the copy beside its source
    client.post(f"/api/links/{unreviewed_link.id}/decide", json={"decision": "accept"})
    [row] = client.get("/api/trail").json()
    assert len(row["evidence"]) == 1
    assert row["saved_copies"][0]["url"] == copy["url"]


def test_ingest_job_from_document_store(client, state, strategy_pdf):
    """a synced document ingests end to end, offline: no llm, so no candidates, and the job
    says why instead of looking like a silent bug"""
    r = client.post("/api/documents/ingest", json={
        "name": strategy_pdf.name, "title": "t", "publisher": "p"})
    assert r.status_code == 202
    job_id = r.json()["id"]
    for _ in range(600):
        job = client.get(f"/api/jobs/{job_id}").json()
        if job["status"] in ("done", "failed"):
            break
        time.sleep(0.1)
    assert job["status"] == "done", job
    assert job["result"]["candidates"] == 0 and job["result"]["warnings"]


def test_review_key_gates_mutations(client, state):
    """with a review key POSTs need the header, GETs stay open. empty key = open review"""
    state.settings.review_key = "k"
    assert client.post("/api/candidates/1/reject").status_code == 403
    assert client.post(
        "/api/candidates/1/reject", headers={"x-review-key": "wrong"}
    ).status_code == 403
    # right key passes the gate, 404 because candidate 1 doesn't exist
    assert client.post(
        "/api/candidates/1/reject", headers={"x-review-key": "k"}
    ).status_code == 404
    assert client.get("/api/candidates").status_code == 200
    assert client.get("/api/meta").json()["review_required"] is True

    # Settings asks before it saves a key, and says which of the two is the matter
    def check(**headers):
        return client.post("/api/review-key/check", headers=headers)
    assert check(**{"x-review-key": "k"}).status_code == 204
    assert "needs the review key" in check().json()["detail"]
    assert "is wrong" in check(**{"x-review-key": "wrong"}).json()["detail"]
    state.settings.review_key = ""


def test_unknown_ids_404(client):
    assert client.get("/api/jobs/nope").status_code == 404
    assert client.post("/api/candidates/999/reject").status_code == 404
    assert client.post(
        "/api/commitments/999/find-evidence").status_code == 404


def test_active_jobs_endpoint_lists_in_flight_work(client):
    res = client.get("/api/jobs", params={"kind": "find_evidence"})
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_request_id_round_trips(client):
    # asgi-correlation-id: we echo a caller's id, or mint one
    echoed = client.get("/healthz", headers={"X-Request-ID": "a" * 32})
    assert echoed.headers["X-Request-ID"] == "a" * 32
    assert len(client.get("/healthz").headers["X-Request-ID"]) == 32


def test_notes_ride_along_but_never_decide(client, state, tmp_path):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import PolicyCandidate, SourceDocument
    from paper_trail.maintenance import main
    doc_id = state.policy.add_document(SourceDocument(title="t", publisher="p"))
    cand_id = state.policy.add_candidate(PolicyCandidate(
        document_id=doc_id, suggested_type=CandidateType.MEASURE,
        text="Utcai fák ültetése", normalized_title="Utcafásítás",
        source_page=1, source_excerpt="…fák ültetése…", excerpt_on_page=True))
    f = tmp_path / "notes.jsonl"
    f.write_text(json.dumps({"subject_kind": "candidate", "subject_id": cand_id,
                             "title_en": "Street trees", "summary_en": "plant trees on streets",
                             "suggestion": "accept", "reason_en": "a concrete measure",
                             "author": "claude"}) + "\n")
    assert main(["notes", "import", str(f)]) == 0
    assert main(["notes", "import", str(f)]) == 0  # re-import updates, no dupes

    cand = client.get("/api/candidates").json()[0]
    assert cand["note"]["title_en"] == "Street trees"
    assert cand["note"]["suggestion"] == "accept"
    # a suggestion is just text, the candidate is still waiting for a person
    assert cand["review_status"] == "unreviewed"


def test_meta_names_the_source_language_of_the_profile(client):
    meta = client.get("/api/meta").json()
    assert (meta["language_name"], meta["language_code"]) == ("Hungarian", "hu")


def test_meta_glossary_comes_from_the_profile(client):
    glossary = client.get("/api/meta").json()["glossary"]
    assert {"term": "M", "meaning": "mitigation: cutting greenhouse gas emissions"} in glossary


def test_workspace_lists_rows_with_stage_counts_and_filters(client, state):
    from paper_trail.domain.enums import CandidateType, ReviewStatus
    from paper_trail.domain.models import PolicyCandidate, SourceDocument

    doc = state.policy.add_document(SourceDocument(title="S", publisher="P", url="https://x/s.pdf"))
    for title, status in (("Fák ültetése", ReviewStatus.UNREVIEWED),
                          ("Napelemek", ReviewStatus.REJECTED)):
        cid = state.policy.add_candidate(PolicyCandidate(
            document_id=doc, suggested_type=CandidateType.MEASURE, text=title,
            normalized_title=title, source_page=3,
            source_excerpt=f"{title}: 2030-ig a kerület minden utcájában megvalósul."))
        state.policy.set_candidate_status(cid, status)
    # and one that is only a heading: its quote is its title and a label
    state.policy.add_candidate(PolicyCandidate(
        document_id=doc, suggested_type=CandidateType.OBJECTIVE, text="Zöld város",
        normalized_title="Zöld város", source_page=2, source_excerpt="Stratégiai cél: Zöld város"))

    body = client.get("/api/workspace").json()
    assert [r["title"] for r in body["rows"]] == ["Fák ültetése"]
    assert body["rows"][0]["stage"] == "confirm"
    assert body["stage_counts"]["rejected"] == 1
    assert body["documents"] == {str(doc): "https://x/s.pdf"}
    # the heading waits out of sight, counted, and not in the stage counts either
    assert body["hidden_headings"] == {"objective": 1} and body["stage_counts"]["confirm"] == 1
    shown = client.get("/api/workspace", params={"headings": True}).json()
    assert sorted(r["title"] for r in shown["rows"]) == ["Fák ültetése", "Zöld város"]
    assert shown["hidden_headings"] == {} and shown["stage_counts"]["confirm"] == 2

    rejected = client.get("/api/workspace", params={"stage": "rejected"}).json()
    assert [r["title"] for r in rejected["rows"]] == ["Napelemek"]
    assert client.get("/api/workspace", params={"q": "nincs"}).json()["rows"] == []


def test_serves_the_built_frontend_and_keeps_api_errors(state, monkeypatch, tmp_path):
    from paper_trail.api.app import create_app

    (tmp_path / "index.html").write_text("<!doctype html><title>Paper Trail</title>")
    monkeypatch.setenv("FRONTEND_DIR", str(tmp_path))
    client = TestClient(create_app())
    assert "<title>Paper Trail</title>" in client.get("/").text
    # a page's own address opens it too, on a reload or from a link
    for page in ("/promises", "/promises/45?record=gap", "/how-it-works", "/about",
                 "/review?stage=done"):
        assert "<title>Paper Trail</title>" in client.get(page).text
    assert client.get("/api/meta").json()["storage"] == "postgres"
    # A mistyped API path is a 404, never the app's HTML.
    missing = client.get("/api/nope")
    assert missing.status_code == 404 and "<html" not in missing.text.lower()
    # The old app's bookmarks still land in the right stage.
    old = client.get("/commitments", follow_redirects=False)
    assert old.headers["location"] == "/review?stage=confirm"


def test_without_a_frontend_build_the_api_still_runs(state, monkeypatch, tmp_path):
    from paper_trail.api.app import create_app

    monkeypatch.setenv("FRONTEND_DIR", str(tmp_path / "missing"))
    client = TestClient(create_app())
    assert client.get("/").status_code == 404
    assert client.get("/healthz").json() == {"ok": True}


def test_api_responses_are_cacheable_only_when_the_deployment_asks(state, monkeypatch):
    from paper_trail.api.app import create_app

    default = TestClient(create_app())
    assert "cache-control" not in default.get("/api/meta").headers
    monkeypatch.setenv("API_CACHE_SECONDS", "120")
    cached = TestClient(create_app())
    assert "s-maxage=120" in cached.get("/api/meta").headers["cache-control"]
    # a write is never cached, and neither are non-API paths
    assert "cache-control" not in cached.get("/healthz").headers
    assert "cache-control" not in cached.get("/api/nope").headers  # errors aren't cached
    assert "cache-control" not in cached.post("/api/meta").headers  # nor are non-GETs


def test_a_reviewer_never_gets_or_leaves_a_kept_answer(state, monkeypatch):
    from paper_trail.api.app import create_app

    monkeypatch.setenv("API_CACHE_SECONDS", "120")
    monkeypatch.setenv("REVIEW_KEY", "sekret")
    cached = TestClient(create_app())
    for key, kept in (("sekret", False), ("guess", True), ("", True)):
        headers = cached.get("/api/meta", headers={"X-Review-Key": key}).headers
        assert ("s-maxage" in headers["cache-control"]) == kept
        assert ("no-store" in headers["cache-control"]) != kept
        assert "x-review-key" in headers["vary"].lower()



# --- the strategy's own page, drawn, with the quote marked -------------------------------------

def _strategy_with_a_quote(state, url="https://city.example/plan.pdf", page=1,
                           excerpt="plant 500 new trees"):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import PolicyCandidate, SourceDocument
    doc_id = state.policy.add_document(SourceDocument(title="t", publisher="p", url=url))
    cand_id = state.policy.add_candidate(PolicyCandidate(
        document_id=doc_id, suggested_type=CandidateType.TARGET, text="500 trees",
        normalized_title="Trees", source_page=page, source_excerpt=excerpt,
        excerpt_on_page=True))
    return doc_id, cand_id


@pytest.fixture
def city_pdf(monkeypatch):
    from paper_trail.sources import pdf_page
    from tests.sources.pdfs import make_pdf
    pdf = make_pdf(["The city will plant 500 new trees by 2030", "and cut emissions."])
    monkeypatch.setattr(pdf_page, "download", lambda url: pdf)
    _forget_pages()


def _forget_pages():
    # pages and highlights are cached per address, and every test uses the same one
    from paper_trail.sources import pdf_page
    for cached in (pdf_page.highlight, pdf_page.page_image, pdf_page.highlights,
                   pdf_page.sheet, pdf_page.sheet_image):
        cached.cache_clear()


def test_a_candidates_quote_is_marked_on_its_page(client, state, city_pdf):
    doc_id, cand_id = _strategy_with_a_quote(state)
    body = client.get(f"/api/candidates/{cand_id}/highlight").json()
    assert body["found"] and body["page"] == 1 and len(body["boxes"]) == 1
    assert body["image_url"] == f"/api/documents/{doc_id}/pages/1/image"
    r = client.get(f"/api/candidates/{cand_id}/highlight")
    assert "s-maxage=86400" in r.headers["cache-control"]  # cdns keep it; it never changes


def test_a_quote_the_page_does_not_contain_is_reported_not_guessed(client, state, city_pdf):
    _, cand_id = _strategy_with_a_quote(state, excerpt="build a bridge over the river")
    body = client.get(f"/api/candidates/{cand_id}/highlight").json()
    assert body["found"] is False and body["boxes"] == []


def test_the_page_image_is_a_cacheable_webp(client, state, city_pdf):
    doc_id, _ = _strategy_with_a_quote(state)
    r = client.get(f"/api/documents/{doc_id}/pages/1/image")
    assert r.status_code == 200 and r.headers["content-type"] == "image/webp"
    assert "max-age" in r.headers["cache-control"]
    assert client.get(f"/api/documents/{doc_id}/pages/9/image").status_code == 404
    assert client.get(f"/api/documents/{doc_id}/pages/0/image").status_code == 422


def test_the_map_places_every_confirmed_quote_in_one_answer(client, state, city_pdf):
    from paper_trail.domain.enums import ReviewStatus
    doc_id, cand_id = _strategy_with_a_quote(state)
    # still waiting to be confirmed, so not on the map
    assert client.get(f"/api/documents/{doc_id}/map").json()["marks"] == []
    state.policy.set_candidate_status(cand_id, ReviewStatus.ACCEPTED)
    body = client.get(f"/api/documents/{doc_id}/map").json()
    assert (body["pages"], body["columns"], body["page_width"]) == (1, 16, 108)
    [mark] = body["marks"]
    assert (mark["candidate_id"], mark["page"], len(mark["boxes"])) == (cand_id, 1, 1)
    # the same place as on the page itself
    alone = client.get(f"/api/candidates/{cand_id}/highlight").json()["boxes"][0]
    assert mark["boxes"][0] == {k: pytest.approx(v, abs=1e-4) for k, v in alone.items()}


def test_the_maps_image_is_a_cacheable_webp_of_every_page(client, state, city_pdf):
    doc_id, _ = _strategy_with_a_quote(state)
    r = client.get(client.get(f"/api/documents/{doc_id}/map").json()["image_url"])
    assert r.status_code == 200 and r.headers["content-type"] == "image/webp"
    assert "max-age" in r.headers["cache-control"]


def test_a_cdn_keeps_the_map_and_its_pictures_only_when_the_deployment_asks(
        client, state, city_pdf):
    doc_id, _ = _strategy_with_a_quote(state)
    base = f"/api/documents/{doc_id}"

    def kept(path):
        return client.get(base + path).headers.get("cache-control", "")

    # where people review, a decision shows on the map at once
    assert not [p for p in ("/map", "/map/image", "/pages/1/image") if "s-maxage" in kept(p)]
    state.settings = state.settings.model_copy(update={"api_cache_seconds": 60})
    assert kept("/map") == "public, s-maxage=60, stale-while-revalidate=604800"
    assert "s-maxage=2592000" in kept("/map/image") and "s-maxage=2592000" in kept("/pages/1/image")
    assert "s-maxage" not in client.get(f"{base}/pages/9/image").headers.get("cache-control", "")


def test_a_strategy_without_an_address_has_no_page_to_show(client, state, city_pdf):
    doc_id, cand_id = _strategy_with_a_quote(state, url="")
    assert client.get(f"/api/candidates/{cand_id}/highlight").status_code == 404
    assert client.get(f"/api/documents/{doc_id}/pages/1/image").status_code == 404
    assert client.get("/api/candidates/99999/highlight").status_code == 404
    assert client.get(f"/api/documents/{doc_id}/map").status_code == 404
    assert client.get(f"/api/documents/{doc_id}/map/image").status_code == 404


def test_a_source_that_cannot_be_read_is_a_bad_gateway(client, state, monkeypatch):
    from paper_trail.sources import pdf_page

    def refuse(url):
        raise pdf_page.PdfUnavailable("source resolves to a private address")
    monkeypatch.setattr(pdf_page, "download", refuse)
    _forget_pages()
    _, cand_id = _strategy_with_a_quote(state)
    r = client.get(f"/api/candidates/{cand_id}/highlight")
    assert r.status_code == 502 and "private address" in r.json()["detail"]


def test_topics_are_the_profiles_and_each_row_names_its_own(client, state):
    state.profile = replace(state.profile, topics=(("trees", "Trees", ("tree",)),))
    _strategy_with_a_quote(state)
    assert client.get("/api/meta").json()["topics"] == [{"code": "trees", "label": "Trees"}]
    [row] = client.get("/api/workspace").json()["rows"]
    assert row["topic"] == "trees"


def test_the_place_is_the_profiles_and_never_the_deployments_name(client, state):
    assert client.get("/api/meta").json()["place"] == "Józsefváros"
    state.profile = replace(state.profile, place="")
    assert client.get("/api/meta").json()["place"] == ""


def test_the_council_letter_is_the_profiles(client, state):
    assert client.get("/api/meta").json()["council_letter"]["body"].startswith("Tisztelt")
    state.profile = replace(state.profile, council_letter={})
    assert client.get("/api/meta").json()["council_letter"] is None


def test_jurisdictions_are_the_profiles_and_an_unknown_one_is_refused(client, state):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import PolicyCandidate, SourceDocument

    meta = client.get("/api/meta").json()
    assert meta["jurisdictions"][0] == {"code": "district_municipality",
                                        "label": "District municipality"}
    assert meta["currency"] == "HUF"
    doc_id = state.policy.add_document(SourceDocument(title="t", publisher="p"))
    cand_id = state.policy.add_candidate(PolicyCandidate(
        document_id=doc_id, suggested_type=CandidateType.MEASURE, text="Fák",
        normalized_title="Fák", source_page=1, source_excerpt="fák", excerpt_on_page=True))
    com_id = client.post(f"/api/candidates/{cand_id}/accept", json={}).json()["commitment_id"]
    assert client.get("/api/commitments").json()[0]["asset_owner_jurisdiction"] == (
        "district_municipality")
    url = f"/api/commitments/{com_id}/jurisdiction"
    bad = client.post(url, json={"jurisdiction": "county_council"})
    # the declared 422 shape, as for any invalid body
    assert bad.status_code == 422 and bad.json()["detail"][0]["loc"] == ["body", "jurisdiction"]
    r = client.post(url, json={"jurisdiction": "public_utility_water"})
    assert r.status_code == 200 and r.json()["asset_owner_jurisdiction"] == "public_utility_water"
