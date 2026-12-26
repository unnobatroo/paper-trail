"""a reviewer adds the link a reader sent as a source, and takes it back"""

import threading
from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
from sqlalchemy.exc import DBAPIError

from paper_trail.domain.enums import CandidateType, RelationshipType
from paper_trail.domain.models import OfficialSource, PolicyCandidate, SourceDocument
from paper_trail.repositories.database import engine
from paper_trail.services.evidence.finding import Sources
from paper_trail.sources.fetch import FetchedPage
from paper_trail.sources.public_link import LinkUnreadable

KEY = "the review key"
REVIEWER = {"X-Review-Key": KEY}
LINK, FOUND_AT = "https://short.example/x", "https://news.example/fak"
QUOTE = "Folytatódik a fák ültetése, 120 új fa van a téren."
TEXT = f"# Időjárás\nHolnap eső várható.\n# Hírek\n{QUOTE}\n# Sport\nDöntetlen."


@pytest.fixture
def page(state, monkeypatch):
    """what the reader's link leads to, without the network"""
    monkeypatch.setattr(state.settings, "review_key", KEY)
    monkeypatch.setattr(state.settings, "save_copies", False)
    page = FetchedPage(url=FOUND_AT, title="Új fák", text=TEXT)
    monkeypatch.setattr(state.reader_links, "_fetch", lambda url, strategies: page)
    return page


@pytest.fixture
def sent(dsn, state, match):
    """a new message about the promise; gives its id"""
    [commitment] = state.policy.commitments()

    def send(url: str | None = LINK) -> int:
        with psycopg.connect(dsn, autocommit=True) as conn:
            row = conn.execute(
                "INSERT INTO reader_messages(commitment_id, kind, url, note) "
                "VALUES (%s, %s, %s, 'x') RETURNING id",
                (commitment.id, "source" if url else "problem", url)).fetchone()
        assert row
        return row[0]
    return send


@pytest.fixture
def post(client, page):
    def call(message: int, action: str, headers=REVIEWER, **body):
        return client.post(f"/api/reader-messages/{message}/{action}", json=body, headers=headers)
    return call


@pytest.fixture
def add(post):
    def call(message: int, **body):
        return post(message, "add", **{"passage": QUOTE,
                                       "relationship": "direct_implementation", **body})
    return call


def _waiting(state) -> int:
    return len(state.reader_messages.waiting())


@pytest.mark.parametrize("site", ["https://news.example/", "https://www.news.example/"])
def test_a_link_is_read_with_the_likeliest_passage_first(state, post, sent, site):
    message = sent()
    got = post(message, "read")
    assert got.status_code == 200 and got.headers["cache-control"] == "no-store"
    body = got.json()
    assert QUOTE in body.pop("passages")[0]
    assert body == {"url": FOUND_AT, "title": "Új fák", "published_on": None,
                    "publisher": "news.example", "official": False, "passage_count": 3,
                    "already": None}
    state.evidence.upsert_official_source(OfficialSource(
        url=site, title="", publisher="Council"))
    body = post(message, "read").json()
    assert (body["publisher"], body["official"]) == ("Council", True)
    assert _waiting(state) == 1


def test_the_passage_becomes_a_confirmed_source_and_the_message_goes(state, match, add, sent):
    got = add(sent(), passage="Folytatódik a  fák\nültetése, 120 új fa van a téren. ")
    assert got.status_code == 201 and got.headers["cache-control"] == "no-store"
    link = state.evidence.link(got.json()["link_id"])
    assert (link.review_status, link.relationship) == ("accepted", "direct_implementation")
    assert link.decided_at is not None
    evidence = state.evidence.evidence(link.evidence_id)
    assert (evidence.url, evidence.title, evidence.snippet) == (FOUND_AT, "Új fák", QUOTE)
    [change] = state.evidence.changes()
    assert (change.kind, change.source_url) == ("evidence_added", FOUND_AT)
    assert _waiting(state) == 0


@pytest.mark.parametrize("body", [
    {"passage": QUOTE.replace("120", "500")}, {"passage": " "}, {"passage": "x" * 2401},
    {"relationship": "probably_unrelated"}, {"relationship": None}, {"relationship": "done"}])
def test_what_is_not_on_the_page_or_says_nothing_is_refused(state, add, sent, body):
    assert add(sent(), **body).status_code == 422
    assert _waiting(state) == 1 and state.evidence.changes() == []


@pytest.mark.parametrize("server_key", [KEY, ""])
def test_nobody_reads_or_adds_without_the_key(state, post, sent, server_key):
    state.settings.review_key = server_key
    for headers in ({}, {"X-Review-Key": "wrong"}, {"X-Review-Key": ""}):
        for action in ("read", "add"):
            assert post(sent(), action, headers, passage=QUOTE,
                        relationship="supporting").status_code == 403


def test_a_page_that_cannot_be_read_says_why(state, post, add, sent, monkeypatch):
    def fail(url, strategies):
        raise LinkUnreadable("The site can't be reached.")
    monkeypatch.setattr(state.reader_links, "_fetch", fail)
    message = sent()
    for got in (post(message, "read"), add(message)):
        assert (got.status_code, got.json()["detail"]) == (422, "The site can't be reached.")
    assert post(sent(None), "read").status_code == 422
    assert post(9999, "read").status_code == 404 and _waiting(state) == 2


@pytest.mark.parametrize("url", [LINK, FOUND_AT])
def test_the_strategy_is_no_source_of_itself(state, page, post, add, sent, url):
    state.policy.add_document(SourceDocument(title="S", publisher="P", url=url))
    message = sent()
    assert post(message, "read").status_code == add(message).status_code == 422


@pytest.mark.parametrize(("url", "publisher"), [
    ("https://council.blog.example/fak", "Council"),
    ("https://archive.council.blog.example/fak", "Council"),
    ("https://www.town.example/fak", "Town"),
    ("https://town.example/fak", "Town"),
    ("https://blog.example/fak", "blog.example"),
    ("https://nottown.example/fak", "nottown.example"),
])
def test_only_a_site_and_what_is_under_it_are_the_publishers(url, publisher):
    registry = [OfficialSource(title="", url="https://council.blog.example/", publisher="Council"),
                OfficialSource(title="", url="https://www.town.example/", publisher="Town")]
    assert Sources(registry, set(), set(), "").publisher(url) == publisher


@pytest.mark.parametrize("found_at", [LINK, FOUND_AT, f"{FOUND_AT}/?ver=2"])
def test_a_decided_page_is_never_overwritten(state, page, post, add, decide, sent, found_at):
    page.url = found_at
    link = add(sent()).json()["link_id"]
    assert decide(link, decision="reject").status_code == 403
    state.review.reject_link(link)
    message = sent()
    assert post(message, "read").json()["already"] == {
        "link_id": link, "review_status": "rejected", "is_source": False}
    assert add(message, relationship="supporting").status_code == 409
    assert state.evidence.link(link).review_status == "rejected" and _waiting(state) == 1


def test_a_page_confirmed_as_unrelated_is_no_source(state, page, match, post, sent):
    page.url = "https://x.hu/a"
    message = sent()
    for relationship, is_source in (("supporting", True), ("probably_unrelated", False)):
        state.review.accept_link(match[1], RelationshipType(relationship))
        already = post(message, "read").json()["already"]
        assert (already["review_status"], already["is_source"]) == ("accepted", is_source)


def test_blank_pages_of_a_pdf_are_no_passages(state, page, post, add, sent):
    page.text = f"<!-- page 1 -->\n\n<!-- page 2 -->\n{QUOTE}\n<!-- page 3 -->\n"
    message = sent()
    body = post(message, "read").json()
    assert (len(body["passages"]), body["passage_count"]) == (1, 1)
    assert add(message, passage="<!-- page 1 -->").status_code == 422
    page.text = f"| {'x' * 2400} |"  # a table row too long to quote, and nothing else
    assert "no passage" in post(message, "read").json()["detail"]


def test_a_page_that_is_only_suggested_is_decided_where_it_is(state, page, match, post, add, sent):
    page.url = "https://x.hu/a"
    message = sent()
    assert post(message, "read").json()["already"]["link_id"] == match[1]
    assert add(message).status_code == 409
    assert state.evidence.link(match[1]).review_status == "unreviewed"


def test_another_commitment_of_the_promise_has_it_already(state, match, post, add, sent):
    [first] = [c.id for c in state.policy.commitments()]
    assert add(sent()).status_code == 201
    # the strategy repeats it, and a person named this one differently
    repeated = state.policy.candidate(match[0]).model_copy(update={"id": None, "source_page": 9})
    second = state.review.accept_candidate(state.policy.add_candidate(repeated), title="Fák 2")
    message = sent()
    with psycopg.connect(state.settings.database_url, autocommit=True) as conn:
        conn.execute("UPDATE reader_messages SET commitment_id = %s WHERE id = %s",
                     (second, message))
    assert add(message).status_code == 409
    # turned down for the first one, published for the second: it is on the site
    with psycopg.connect(state.settings.database_url, autocommit=True) as conn:
        conn.execute("UPDATE links SET commitment_id = %s", (second,))
        conn.execute("""
            INSERT INTO links(id, evidence_id, commitment_id, review_status, relationship,
                              suggested_relationship)
            OVERRIDING SYSTEM VALUE
            SELECT 0, evidence_id, %s, 'accepted', 'probably_unrelated', suggested_relationship
            FROM links WHERE review_status = 'accepted'""", (first,))
    assert post(message, "read").json()["already"]["is_source"] is True


def test_if_anything_fails_the_message_stays(state, add, sent, monkeypatch):
    message = sent()

    def fail(*args):
        raise RuntimeError
    monkeypatch.setattr(state.evidence, "_record_change", fail)
    with pytest.raises(RuntimeError):
        add(message)
    assert _waiting(state) == 1 and len(state.evidence.links()) == 1


def test_a_message_that_was_moved_while_the_page_was_read_stays(state, dsn, page, add, sent,
                                                               monkeypatch):
    """merging duplicates gives it to another commitment, and deletes the one it was about"""
    message = sent()
    [commitment] = state.policy.commitments()
    kept = state.policy.add_commitment(
        commitment.model_copy(update={"id": None, "candidate_id": None}))

    def fetch(url, strategies):
        with psycopg.connect(dsn, autocommit=True) as conn:
            conn.execute("UPDATE reader_messages SET commitment_id = %s", (kept,))
        return page
    monkeypatch.setattr(state.reader_links, "_fetch", fetch)
    assert add(message).status_code == 404
    assert _waiting(state) == 1 and len(state.evidence.links()) == 1


@pytest.mark.parametrize("messages", [1, 2])
def test_two_clicks_at_once_give_one_source(state, page, add, sent, monkeypatch, messages):
    """on the same message, or on two with the same link"""
    ids = [sent() for _ in range(messages)]
    both_read_it = threading.Barrier(2)

    def fetch(url, strategies):
        both_read_it.wait(timeout=5)
        return page
    monkeypatch.setattr(state.reader_links, "_fetch", fetch)
    with ThreadPoolExecutor(2) as pool:
        codes = sorted(r.status_code for r in pool.map(add, [ids[0], ids[-1]]))
    assert codes == [201, 404 if messages == 1 else 409]
    assert len(state.evidence.links()) == 2 and len(state.evidence.changes()) == 1


@pytest.fixture
def undecided(state, match) -> int:
    """a passage of the strategy that nobody has decided on"""
    [document] = state.policy.documents()
    return state.policy.add_candidate(PolicyCandidate(
        document_id=document.id, suggested_type=CandidateType.MEASURE, text="Padok",
        normalized_title="Padok kihelyezése", source_page=4, source_excerpt="Tíz padot teszünk ki.",
        excerpt_on_page=True))


@pytest.fixture
def live_login(dsn, state, read_only_dsn):
    """the public site's login: read-only unless a transaction says otherwise, and with rights for
    a reviewer's decisions alone"""
    with psycopg.connect(dsn, autocommit=True) as conn:
        for grant in ("INSERT, DELETE ON reader_messages, used_challenges",
                      "INSERT ON evidence, links, changes",
                      "UPDATE (review_status, relationship, decided_at) ON links",
                      "UPDATE (done_at) ON commitments"):
            conn.execute(f"GRANT {grant} TO test_reader")
        conn.execute(f"ALTER DATABASE {conn.info.dbname} SET default_transaction_read_only = on")
    live = engine(read_only_dsn)
    for repo in (state.policy, state.evidence, state.reader_messages._messages,
                 state.evidence_svc.recorder._places._store):
        repo._engine = live
    yield read_only_dsn
    live.dispose()


def test_with_the_live_sites_rights_a_reviewer_can_decide(
        client, state, match, live_login, post, add, sent):
    def call(url, **body):
        return client.post(url, json=body, headers=REVIEWER)
    with psycopg.connect(state.settings.database_url, autocommit=True) as conn:
        conn.execute("SET default_transaction_read_only = off")
        row = conn.execute("INSERT INTO reader_messages(commitment_id, kind, url) SELECT id, "
                           "'source', %s FROM commitments RETURNING id", (LINK,)).fetchone()
    assert row
    promise, suggested = match
    assert post(row[0], "read").status_code == 200
    link = add(row[0]).json()["link_id"]

    done = f"/api/promises/{promise}/done"
    assert call(done, done=True).json()["done_at"]
    assert call(done, done=False).json()["done_at"] is None
    assert call(done, done=True).json()["done_at"]
    decide = f"/api/links/{link}/decide"
    assert call(decide, decision="accept", relationship="supporting").status_code == 200
    assert call(decide, decision="reject", reason="wrong tree").status_code == 200
    assert call(f"/api/links/{suggested}/decide", decision="accept").status_code == 200
    kinds = [change.kind.value for change in reversed(state.evidence.changes())]
    assert kinds == ["evidence_added", "marked_done", "done_withdrawn", "marked_done",
                     "relationship_changed", "done_withdrawn", "evidence_withdrawn",
                     "evidence_added"]


def test_with_the_live_sites_rights_nothing_else_can_change(client, state, undecided, live_login):
    refused = (psycopg.errors.InsufficientPrivilege, psycopg.errors.ReadOnlySqlTransaction)
    assert client.get("/api/meta").json()["sources_only"] is True
    [commitment] = state.policy.commitments()
    owner = commitment.asset_owner_jurisdiction
    for url, body in ((f"/api/candidates/{undecided}/accept", {}),
                      (f"/api/candidates/{undecided}/reject", {}),
                      (f"/api/commitments/{commitment.id}/jurisdiction", {"jurisdiction": owner})):
        with pytest.raises(DBAPIError) as error:
            client.post(url, json=body, headers=REVIEWER)
        assert isinstance(error.value.orig, refused)
    # also in a transaction that may write: the rights alone refuse it
    with psycopg.connect(live_login) as conn:
        for sql in ("UPDATE evidence SET snippet = 'x'", "UPDATE links SET score = 1",
                    "UPDATE commitments SET title = 'x'", "UPDATE candidates SET text = 'x'",
                    "DELETE FROM links", "DELETE FROM changes", "UPDATE changes SET reason = 'x'",
                    "INSERT INTO budgets(evidence_id, kind) VALUES (1, 'x')"):
            conn.execute("SET TRANSACTION READ WRITE")
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                conn.execute(sql)
            conn.rollback()
