"""the promises' own addresses: the app's page, with tags for whoever unfolds a shared link"""

from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from paper_trail.domain.enums import ReviewStatus

INDEX = b"<!doctype html>\r\n<head><title>Paper Trail</title></head>\n"


@pytest.fixture
def site(state, monkeypatch, tmp_path):
    """the api with a built app beside it"""
    from paper_trail.api.app import create_app

    (tmp_path / "index.html").write_bytes(INDEX)
    monkeypatch.setenv("FRONTEND_DIR", str(tmp_path))
    return lambda: TestClient(create_app())


def test_a_promises_page_carries_its_preview(site, state, decide, match):
    promise, link = match
    client = site()
    waiting = client.get(f"/promises/{promise}")
    assert waiting.headers["content-type"].startswith("text/html")
    assert 'content="Page 3 of S."' in waiting.text and "confirmed source" not in waiting.text
    decide(link, decision="accept", relationship="direct_implementation")
    state.review.set_done(promise, True)
    done = client.get(f"/promises/{promise}").text
    assert 'content="Evidence it’s done. 1 confirmed source."' in done
    assert f'content="http://testserver/api/promises/{promise}/preview.png"' in done
    assert client.head(f"/promises/{promise}").status_code == 200


@pytest.mark.parametrize("path", ["/promises", "/promises/9999", "/promises/abc",
                                  "/promises/%22%3E"])
def test_any_other_address_is_the_apps_own_page_unchanged(site, match, path):
    r = site().get(path)
    assert r.status_code == 200 and r.content == INDEX


@pytest.mark.parametrize("path", ["/what-changed", "/how-it-works", "/about", "/login", "/review"])
def test_the_other_pages_are_the_apps_own(site, path):
    assert site().get(path).content == INDEX


def test_an_address_nobody_knows_gets_the_page_that_says_so(site):
    client = site()
    r = client.get("/nowhere")
    assert r.status_code == 404 and r.content == INDEX
    for missing in ("/assets/gone.js", "/api/gone"):
        r = client.get(missing)
        assert r.status_code == 404 and r.content != INDEX


def test_browsers_keep_the_files_whose_names_change_with_them(site, tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "index-abc.js").write_text("1")
    client = site()
    assert "immutable" in client.get("/assets/index-abc.js").headers["cache-control"]
    assert "immutable" not in client.get("/").headers.get("cache-control", "")


def test_a_promise_nobody_confirmed_has_the_plain_page_and_no_picture(site, state, match):
    client = site()
    for status in (ReviewStatus.UNREVIEWED, ReviewStatus.REJECTED):
        state.policy.set_candidate_status(match[0], status)
        assert client.get(f"/promises/{match[0]}").content == INDEX
        assert client.get(f"/api/promises/{match[0]}/preview.png").status_code == 404


def test_the_picture_is_a_cacheable_png(site, match):
    client = site()
    r = client.get(f"/api/promises/{match[0]}/preview.png")
    assert r.headers["content-type"] == "image/png" and "max-age" in r.headers["cache-control"]
    assert Image.open(BytesIO(r.content)).size == (1200, 630)
    assert client.get("/api/promises/9999/preview.png").status_code == 404


def test_the_pages_are_not_part_of_the_api_and_a_read_only_site_caches_them(
        site, match, monkeypatch):
    monkeypatch.setenv("API_CACHE_SECONDS", "120")
    client = site()
    assert not [p for p in client.get("/openapi.json").json()["paths"] if p.startswith("/promises")]
    assert "s-maxage=120" in client.get(f"/promises/{match[0]}").headers["cache-control"]


def test_a_login_that_can_only_read_serves_the_previews(
        site, read_only_dsn, match, monkeypatch):
    from paper_trail.api.deps import get_state

    monkeypatch.setenv("DATABASE_URL", read_only_dsn)
    get_state.cache_clear()
    client = site()
    for path in (f"/promises/{match[0]}", f"/api/promises/{match[0]}/preview.png"):
        assert client.get(path).status_code == 200, path
