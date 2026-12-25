"""readers' messages over http: who may send, who may read, and what keeps bots out"""

import logging
from datetime import UTC, datetime, timedelta

import altcha
import psycopg
import pytest
from sqlalchemy.exc import IntegrityError

from paper_trail.domain.models import ReaderMessage
from paper_trail.repositories import reader_messages as inbox
from paper_trail.services import reader_messages as service

SECRET, KEY = "s" * 32, "the review key"
URL = "/api/reader-messages"
REVIEWER = {"X-Review-Key": KEY}


@pytest.fixture
def switched_on(monkeypatch, state):
    monkeypatch.setattr(state.settings, "review_key", KEY)
    monkeypatch.setattr(state.reader_messages, "_secret", SECRET)
    monkeypatch.setattr(service, "COST", 1)


@pytest.fixture
def solved(client, switched_on):
    """a new challenge from the api, solved as a browser would"""
    def solve() -> str:
        challenge = altcha.Challenge.from_dict(client.get(f"{URL}/challenge").json())
        solution = altcha.solve_challenge(challenge)
        assert solution
        return altcha.Payload(challenge, solution).to_base64()
    return solve


@pytest.fixture
def send(client, match, solved):
    def post(**body):
        return client.post(URL, json={"promise_id": match[0], "kind": "problem",
                                      "note": "It is the other street.",
                                      "altcha": body.pop("altcha", None) or solved(), **body})
    return post


def test_a_reviewer_reads_what_was_sent_and_deletes_it(client, match, send):
    assert send().status_code == 201
    link = "https://jozsefvaros.hu/hír?a=1"
    assert send(kind="source", url=f" {link} ", note="  ").status_code == 422  # an empty note
    assert send(kind="source", url=f" {link} ", note=None).status_code == 201
    got = client.get(URL, headers=REVIEWER)
    assert got.headers["cache-control"] == "no-store"
    source, problem = got.json()
    assert (source["kind"], source["url"], source["note"]) == ("source", link, None)
    assert (problem["promise_id"], problem["promise_title"]) == (match[0], "Fák ültetése")
    assert set(problem) == {
        "id", "created_at", "kind", "url", "note", "promise_id", "promise_title"}
    assert client.delete(f"{URL}/{problem['id']}", headers=REVIEWER).status_code == 200
    assert client.delete(f"{URL}/{problem['id']}", headers=REVIEWER).status_code == 404
    assert [m["id"] for m in client.get(URL, headers=REVIEWER).json()] == [source["id"]]


@pytest.mark.parametrize("server_key", [KEY, ""])
def test_nobody_reads_or_deletes_without_the_key_even_when_none_is_set(
        client, state, send, server_key):
    send()
    state.settings.review_key = server_key
    for headers in ({}, {"X-Review-Key": "wrong"}, {"X-Review-Key": ""}):
        assert client.get(URL, headers=headers).status_code == 403
        assert client.delete(f"{URL}/1", headers=headers).status_code == 403
    assert len(state.reader_messages.waiting()) == 1


def test_a_cached_site_never_caches_any_of_it(client, state, solved, monkeypatch):
    state.settings.review_key = KEY
    monkeypatch.setenv("API_CACHE_SECONDS", "60")
    from fastapi.testclient import TestClient

    from paper_trail.api.app import create_app
    cached = TestClient(create_app())
    assert "s-maxage" in cached.get("/api/meta").headers["cache-control"]
    assert cached.get(f"{URL}/challenge").headers["cache-control"] == "no-store"
    assert cached.get(URL, headers=REVIEWER).headers["cache-control"] == "no-store"


@pytest.mark.parametrize("body", [
    {"kind": "source", "note": "no link"},
    {"kind": "problem", "note": None, "url": "https://x.hu"},
    {"kind": "praise"},
    {"note": "x" * 501},
    {"note": "a\x00b"},
    {"url": "https://x.hu/" + "a" * 2000},
    {"url": "https://x.hu/a\x00b"},
    {"url": "https://x.hu/a b"},
    {"url": "javascript:alert(1)"},
    {"url": "ftp://x.hu"},
    {"url": "x.hu"},
    {"note": "a\0b"},
    {"url": "https://x.hu/\0"},
])
def test_what_does_not_fit_is_refused(send, state, body):
    assert send(**body, altcha="not looked at").status_code == 422
    assert state.reader_messages.waiting() == []


def test_the_longest_ones_fit(send):
    url = "https://x.hu/" + "a" * (2000 - len("https://x.hu/"))
    assert send(note="ű" * 500, url=url).status_code == 201


def test_a_challenge_works_once(send, solved, state, monkeypatch):
    once = solved()
    assert send(altcha=once).status_code == 201
    with monkeypatch.context() as patch:  # refused before any real work
        patch.setattr(state.reader_messages, "_promises", None)
        assert send(altcha=once).status_code == 400
    # two at the same moment: both pass the first look, only one is kept
    monkeypatch.setattr(state.reader_messages._messages, "is_used", lambda challenge: False)
    assert send(altcha=once).status_code == 400
    assert len(state.reader_messages.waiting()) == 1


def test_an_expired_or_forged_challenge_does_not_work(send, solved, monkeypatch, state):
    monkeypatch.setattr(service, "VALID_SECONDS", -1)
    assert send(altcha=solved()).status_code == 400
    monkeypatch.setattr(service, "VALID_SECONDS", 600)
    theirs = altcha.create_challenge("PBKDF2/SHA-256", 1, hmac_secret="another secret",
                                     expires_at=datetime.now(UTC) + timedelta(minutes=5))
    solution = altcha.solve_challenge(theirs)
    assert solution
    assert send(altcha=altcha.Payload(theirs, solution).to_base64()).status_code == 400
    assert send(altcha="nonsense").status_code == 400
    assert state.reader_messages.waiting() == []


def test_used_challenges_are_forgotten_after_they_expired(send, dsn):
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute("INSERT INTO used_challenges VALUES ('old', now() - interval '2 hours'), "
                     "('recent', now() - interval '1 minute')")
        send()
        left = {s for (s,) in conn.execute("SELECT signature FROM used_challenges")}
    assert "old" not in left and "recent" in left and len(left) == 2


@pytest.mark.parametrize("cap", ["MAX_WAITING", "MAX_WAITING_PER_PROMISE"])
def test_a_full_inbox_takes_no_more_and_leaves_the_challenge_usable(
        client, send, solved, monkeypatch, cap):
    monkeypatch.setattr(inbox, cap, 1)
    assert send().status_code == 201
    solution = solved()
    assert send(altcha=solution).status_code == 409
    [message] = client.get(URL, headers=REVIEWER).json()
    client.delete(f"{URL}/{message['id']}", headers=REVIEWER)
    assert send(altcha=solution).status_code == 201


def test_a_promise_with_two_commitments_has_one_limit(match, state, send, monkeypatch):
    monkeypatch.setattr(inbox, "MAX_WAITING_PER_PROMISE", 1)
    assert send().status_code == 201
    [(message, _, _)] = state.reader_messages.waiting()
    with pytest.raises(inbox.InboxFull):
        state.reader_messages._messages.add(
            message, [9999, message.commitment_id], "x", datetime.now(UTC))


def test_a_promise_that_is_not_there(send):
    assert send(promise_id=9999).status_code == 404


def test_switched_off_there_is_nothing_to_send_to(client, state, match):
    assert client.get("/api/meta").json()["reader_messages"] is False
    assert client.get(f"{URL}/challenge").status_code == 404
    body = {"promise_id": match[0], "kind": "problem", "note": "x", "altcha": "x"}
    assert client.post(URL, json=body).status_code == 404


def test_switched_on_the_site_knows(client, switched_on):
    assert client.get("/api/meta").json()["reader_messages"] is True


def test_nothing_that_was_sent_gets_into_the_logs(send, state, caplog):
    caplog.set_level(logging.DEBUG)
    send(note="my secret words", url="https://secret.example/")
    with pytest.raises(IntegrityError) as error:  # no such commitment
        state.reader_messages._messages.add(
            ReaderMessage(kind="problem", note="my secret words"), [9999], "x",
            datetime.now(UTC))
    assert "secret" not in caplog.text and "secret" not in str(error.value)


def test_a_login_that_is_read_only_by_default_can_send_and_delete(
        client, state, send, dsn, read_only_dsn):
    """the live site's: it reads, and has rights on these two tables only"""
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute("GRANT INSERT, DELETE ON reader_messages, used_challenges TO test_reader")
        conn.execute(f"ALTER DATABASE {conn.info.dbname} SET default_transaction_read_only = on")
    state.reader_messages._messages = inbox.ReaderMessageRepository(read_only_dsn)
    try:
        with psycopg.connect(read_only_dsn) as conn, pytest.raises(
                psycopg.errors.ReadOnlySqlTransaction):
            conn.execute("DELETE FROM reader_messages")
        assert send().status_code == 201
        [message] = client.get(URL, headers=REVIEWER).json()
        assert client.delete(f"{URL}/{message['id']}", headers=REVIEWER).status_code == 200
    finally:
        state.reader_messages._messages._engine.dispose()


def test_the_worker_sees_none_of_it(worker_dsn):
    with psycopg.connect(worker_dsn, autocommit=True) as conn:
        for table in ("reader_messages", "used_challenges"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                conn.execute(f"SELECT * FROM {table}")
