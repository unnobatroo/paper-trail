"""the public record over http: reading it, following it, and giving a reason for a correction"""

from fastapi.testclient import TestClient


def test_a_correction_shows_its_reason_on_the_promise(client, decide, match):
    promise, link = match
    decide(link, decision="accept", relationship="direct_implementation")
    decide(link, decision="reject", reason="  It is another street.  ")
    body = client.get(f"/api/promises/{promise}/changes").json()
    assert [(c["kind"], c["correction"], c["reason"]) for c in body] == [
        ("evidence_withdrawn", True, "It is another street."), ("evidence_added", False, None)]
    assert body == client.get("/api/changes").json()
    assert body[0]["promise_id"] == promise
    # the id is the one the workspace links to
    assert client.get("/api/workspace").json()["rows"][0]["id"] == promise
    assert len(client.get("/api/changes", params={"limit": 1}).json()) == 1


def test_the_record_names_the_decision_that_corrects_each_source(client, decide, match):
    _, link = match
    decide(link, decision="accept", relationship="direct_implementation")
    trail = client.get("/api/workspace").json()["rows"][0]["trail"][0]
    assert trail["link_ids"] == [link]


def test_a_blank_reason_is_no_reason_and_a_long_one_is_refused(client, decide, match):
    promise, link = match
    decide(link, decision="accept", relationship="direct_implementation")
    assert decide(link, decision="reject", reason="x" * 501).status_code == 422
    assert decide(link, decision="reject", reason="   ").status_code == 200
    assert client.get(f"/api/promises/{promise}/changes").json()[0]["reason"] is None


def test_an_unknown_promise_is_a_404_and_a_new_one_has_an_empty_history(client, match):
    assert client.get("/api/promises/9999/changes").status_code == 404
    assert client.get(f"/api/promises/{match[0]}/changes").json() == []


def test_the_feed_links_to_the_public_address(client, decide, state, match):
    promise, link = match
    decide(link, decision="accept", relationship="direct_implementation")
    r = client.get("/api/feed.xml")
    assert r.headers["content-type"] == "application/atom+xml"
    assert f"http://testserver/promises/{promise}" in r.text
    state.settings.public_url = "https://site.example/"
    assert f"https://site.example/promises/{promise}" in client.get("/api/feed.xml").text


def test_a_login_that_can_only_read_serves_the_history(
        decide, read_only_dsn, match, monkeypatch):
    from paper_trail.api.app import create_app
    from paper_trail.api.deps import get_state

    promise, link = match
    decide(link, decision="accept", relationship="direct_implementation")
    monkeypatch.setenv("DATABASE_URL", read_only_dsn)
    get_state.cache_clear()
    reader = TestClient(create_app())
    for path in ("/api/changes", f"/api/promises/{promise}/changes", "/api/feed.xml"):
        assert reader.get(path).status_code == 200, path
