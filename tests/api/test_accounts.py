"""logging in: what it opens, and what keeps others out"""

import re

import psycopg
import pytest
from sqlalchemy.exc import DBAPIError

from paper_trail.maintenance import main
from paper_trail.repositories.accounts import MAX_TRIES, AccountRepository
from paper_trail.services.accounts import AccountService
from tests.logins import as_login

# what a visitor may send
OPEN = {("POST", "/api/login"), ("POST", "/api/logout"), ("POST", "/api/reader-messages")}


def _log_in(client, password: str, name: str = "anna"):
    return client.post("/api/login", json={"name": name, "password": password})


def _may_change(client) -> bool:
    # there is no candidate 1: past the gate that is a 404
    return client.post("/api/candidates/1/reject").status_code == 404


def test_every_change_needs_a_login(visitor):
    paths = visitor.get("/openapi.json").json()["paths"]
    changes = {(method.upper(), path) for path, methods in paths.items() for method in methods
               if method != "get"}
    assert changes > OPEN
    for method, path in changes - OPEN:
        assert visitor.request(method, re.sub(r"{\w+}", "1", path)).status_code == 401, path


def test_a_name_and_password_open_it_until_logging_out(visitor, state):
    password = state.accounts.add(" Anna  Kis ")
    wrong, unknown = _log_in(visitor, "guess", "anna kis"), _log_in(visitor, password, "bela")
    assert wrong.status_code == unknown.status_code == 401 and wrong.json() == unknown.json()
    assert not _may_change(visitor)
    # postgres can't look for this one
    assert _log_in(visitor, password, "anna\0kis").status_code == 422

    cookie = _log_in(visitor, password, "ANNA KIS ").headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" not in cookie
    assert _may_change(visitor)

    [token] = visitor.cookies.values()
    assert visitor.post("/api/logout").status_code == 204
    assert not visitor.cookies
    # the cookie a thief kept is worth nothing either
    visitor.cookies.set("paper-trail-login", token)
    assert not _may_change(visitor)


def test_the_cookie_only_travels_encrypted_where_the_site_does(visitor, state):
    state.settings.public_url = "https://trail.example"
    assert "secure" in _log_in(visitor, state.accounts.add("anna")).headers["set-cookie"].lower()


def test_guessing_is_stopped_for_a_while(visitor, state, dsn):
    password = state.accounts.add("anna")
    for _ in range(MAX_TRIES):
        assert _log_in(visitor, "guess").status_code == 401
    assert _log_in(visitor, password).status_code == 401
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute("UPDATE accounts SET last_try_at = now() - interval '16 minutes'")
    # one more wrong one counts from the start, and the right one clears the count
    assert _log_in(visitor, "guess").status_code == 401
    assert _log_in(visitor, password).status_code == 204
    with psycopg.connect(dsn) as conn:
        assert conn.execute("SELECT tries FROM accounts").fetchone() == (0,)


def test_a_login_ends_after_a_while(client, dsn):
    assert _may_change(client)
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute("UPDATE logins SET expires_at = now()")
    assert not _may_change(client)


def test_accounts_are_given_and_taken_on_the_command_line(visitor, state, capsys, monkeypatch):
    def run(*args) -> list[str]:
        assert main(["account", *args]) == 0
        return capsys.readouterr().out.split()

    [first] = run("add", "Anna")
    assert run("list") == ["anna"]
    assert _log_in(visitor, first).status_code == 204
    [second] = run("password", "anna")
    assert not _may_change(visitor) and _log_in(visitor, first).status_code == 401
    assert _log_in(visitor, second).status_code == 204
    # one they typed themselves is not printed
    monkeypatch.setattr("typer.prompt", lambda *_, **__: "a long enough one")
    assert "enough" not in run("password", "anna", "--choose")
    assert _log_in(visitor, "a long enough one").status_code == 204
    run("remove", "anna")
    assert not _may_change(visitor) and run("list") == []


def test_the_apis_own_database_login_can_log_in_but_not_make_accounts(state, dsn):
    password = state.accounts.add("anna")
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute(f"ALTER DATABASE {conn.info.dbname} SET default_transaction_read_only = on")
    repo = AccountRepository(as_login(dsn, "paper_trail_api"))
    api = AccountService(repo)
    try:
        token = api.log_in("anna", password)
        assert token and api.is_logged_in(token)
        api.log_out(token)
        assert not api.is_logged_in(token)
        with psycopg.connect(repo.dsn) as conn:
            conn.execute("SET TRANSACTION READ WRITE")
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                conn.execute("UPDATE accounts SET password_hash = 'x'")
        with pytest.raises(DBAPIError):
            api.add("bela")
    finally:
        repo._engine.dispose()
