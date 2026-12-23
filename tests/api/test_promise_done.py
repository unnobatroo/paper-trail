"""marking a promise as done over http, and what its row then says"""

from paper_trail.domain.models import OfficialSource


def test_a_city_report_is_reported_until_a_person_says_the_promise_is_done(
        client, state, decide, match):
    promise, link = match
    state.evidence.upsert_official_source(OfficialSource(url="https://x.hu/a", title="Report",
                                                         progress_report=True))

    def row():
        [row] = client.get("/api/workspace").json()["rows"]
        return row["verdict"], row["done_at"]

    def done(**body):
        return client.post(f"/api/promises/{promise}/done", json=body)

    assert done(done=True).status_code == 409
    assert client.post("/api/promises/9999/done", json={"done": True}).status_code == 404
    decide(link, decision="accept", relationship="direct_implementation")
    assert row() == ("reported", None)
    marked = done(done=True).json()["done_at"]
    assert marked and row() == ("done", marked)
    # the source keeps its label: the mark doesn't make it independent
    trail = client.get("/api/workspace").json()["rows"][0]["trail"][0]
    assert trail["evidence"][0]["progress_report"] is True
    assert client.get(f"/api/links/{link}").json()["evidence"]["progress_report"] is True
    assert done(done=False, reason=" Only one street. ").json() == {"done_at": None}
    assert row() == ("reported", None)
    newest = client.get("/api/changes").json()[0]
    assert (newest["kind"], newest["correction"], newest["reason"], newest["source_title"]) == (
        "done_withdrawn", True, "Only one street.", None)
    done(done=True)
    decide(link, decision="reject")
    assert row() == ("unsearched", None)


def test_the_mark_needs_the_review_key(client, state, match):
    state.settings.review_key = "k"
    assert client.post(f"/api/promises/{match[0]}/done", json={"done": True}).status_code == 403
