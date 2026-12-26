"""reading a stranger's link, from a real server on this computer"""

import gzip
import socket
import threading
import time
from functools import partial
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from paper_trail.sources import public_link
from paper_trail.sources.public_link import LinkUnreadable, read_link
from tests.sources.pdfs import make_pdf

ARTICLE = ("<html><head><title>Fák a Népszínház utcában</title></head><body><article><p>"
           + "A kerület 120 új fát ültetett az utcában. " * 20 + "</p></article></body></html>")


REDIRECTS = {
    "/old.pdf": "/report.pdf?ver=2",
    "/moved": "/article?a=1#here", "/loop": "/loop",
    "/inside": "http://169.254.169.254/latest/meta-data",
    "/other-port": "http://news.example:22/",
}
PAGES = {
    "/article": ("text/html; charset=utf-8", ARTICLE.encode()),
    "/app": ("text/html", b"<html><body><div id=root></div><script src=a.js></script></body>"),
    "/scan.pdf": ("application/pdf", make_pdf([])),
    "/report.pdf": ("application/pdf", make_pdf(["120 trees were planted"])),
    "/broken.pdf": ("application/pdf", b"%PDF-1.7 nothing"),
    "/cover": ("text/html", b"<p>" + b"The council planted trees. " * 20
               + b'</p><iframe src="http://169.254.169.254/a.pdf"></iframe>'),
    "/viewer": ("text/html", b'<iframe src="/report.pdf"></iframe>'),
    "/moved-viewer": ("text/html", b'<iframe src="/old.pdf"></iframe>'),
    "/photo": ("image/jpeg", b"\xff\xd8"),
    "/table.xlsx": ("application/octet-stream", b"PK"),
}


class _Site(BaseHTTPRequestHandler):
    seen: list[str]

    def do_GET(self):
        self.seen.append(self.headers["Host"])
        path = self.path.split("?")[0]
        if path == "/slow":
            self._drip()
        elif path == "/packed":
            self._pack()
        elif path in REDIRECTS:
            self._answer(302, b"", Location=REDIRECTS[path])
        elif path in PAGES:
            kind, body = PAGES[path]
            self._answer(200, body, **{"Content-Type": kind})
        elif path == "/nowhere":
            self._answer(302, ARTICLE.encode())
        else:
            self._answer(404, b"")

    def _answer(self, status: int, body: bytes, **headers: str) -> None:
        self.send_response(status)
        for name, value in {**headers, "Content-Length": str(len(body))}.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def _pack(self) -> None:
        """compressed, and the first piece holds nothing to read yet"""
        packed = gzip.compress(ARTICLE.encode())
        self.send_response(200)
        for name, value in {"Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip",
                            "Transfer-Encoding": "chunked"}.items():
            self.send_header(name, value)
        self.end_headers()
        for piece in (packed[:10], packed[10:], b""):
            self.wfile.write(b"%x\r\n%b\r\n" % (len(piece), piece))
            self.wfile.flush()
            time.sleep(0.05)

    def _drip(self) -> None:
        """always a little more, so no single wait is ever too long"""
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        try:
            for _ in range(200):
                self.wfile.write(b" ")
                self.wfile.flush()
                time.sleep(0.02)
        except OSError:
            pass  # the reader gave up, as it should

    def log_message(self, *args):
        pass


@pytest.fixture
def looked_up(monkeypatch):
    """every name looked up; *.example is this computer"""
    names, real = [], socket.getaddrinfo

    def look_up(host, port, *args, **kwargs):
        names.append(host)
        return real("127.0.0.1" if str(host).endswith(".example") else host, port, *args, **kwargs)
    monkeypatch.setattr(socket, "getaddrinfo", look_up)
    return names


@pytest.fixture
def site(monkeypatch, looked_up):
    """the address of a site that counts as public, though it runs here"""
    _Site.seen = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(public_link, "_WEB_PORTS", (None, 80, server.server_port))
    monkeypatch.setattr(public_link, "IPFilterAdapter",
                        partial(public_link.IPFilterAdapter, allow_loopback=True))
    yield f"http://news.example:{server.server_port}"
    server.shutdown()
    server.server_close()


def test_a_page_is_read_where_its_link_ends(site):
    page = read_link(f"{site}/moved")
    assert page.url == f"{site}/article?a=1"
    assert page.title == "Fák a Népszínház utcában" and "120 új fát" in page.text


def test_a_compressed_page_is_read_to_its_end(site):
    assert read_link(f"{site}/packed").text == read_link(f"{site}/article").text


def test_a_page_counts_without_a_document_that_may_not_be_opened(site):
    assert "planted trees" in read_link(f"{site}/cover").text


@pytest.mark.parametrize("path", ["/viewer", "/moved-viewer"])
def test_a_document_that_is_never_shown_is_left_out(site, path):
    assert "120 trees were planted" in read_link(f"{site}{path}").text
    with pytest.raises(LinkUnreadable):
        read_link(f"{site}{path}", {"news.example/report.pdf"})


def test_a_pdf_is_read(site):
    assert "120 trees were planted" in read_link(f"{site}/report.pdf").text


def test_the_name_is_looked_up_once_and_the_site_still_hears_it(site, looked_up):
    """a second lookup could answer with another address than the one that was checked"""
    read_link(f"{site}/article")
    assert looked_up.count("news.example") == 1
    assert _Site.seen == [site.removeprefix("http://")]


@pytest.mark.parametrize("url", [
    "http://127.0.0.1/", "http://localhost/", "http://10.0.0.1/", "http://169.254.169.254/",
    "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://2130706433/", "http://0.0.0.0/",
    "http://news.example/", "http://100.64.0.1/", "http://x.hu:5432/", "ftp://x.hu/a",
    "file:///etc/passwd", "https://user:secret@x.hu/a"])
def test_only_public_websites(looked_up, url):
    with pytest.raises(LinkUnreadable, match="public website"):
        read_link(url)


@pytest.mark.parametrize(("path", "why"), [
    ("inside", "public website"), ("other-port", "public website"), ("loop", "too many times"),
    ("gone", "404"), ("nowhere", "302"), ("app", "JavaScript"), ("scan.pdf", "scan"),
    ("broken.pdf", "damaged"), ("photo", "not a page"), ("table.xlsx", "Excel")])
def test_what_cannot_be_read_says_why(site, path, why):
    with pytest.raises(LinkUnreadable, match=why):
        read_link(f"{site}/{path}")


def test_a_file_that_is_too_large(site, monkeypatch):
    monkeypatch.setattr(public_link, "MAX_BYTES", 100)
    with pytest.raises(LinkUnreadable, match="larger"):
        read_link(f"{site}/article")


def test_a_site_that_never_finishes_or_text_that_takes_forever(site, monkeypatch):
    monkeypatch.setattr(public_link, "READ_SECONDS", 0.3)
    started = time.monotonic()
    with pytest.raises(LinkUnreadable, match="too long"):
        read_link(f"{site}/slow")
    monkeypatch.setattr(public_link, "read", lambda *args: time.sleep(3))
    with pytest.raises(LinkUnreadable, match="too long"):
        read_link(f"{site}/article")
    assert time.monotonic() - started < 2


def test_a_site_that_is_not_there(site, monkeypatch):
    with socket.create_server(("127.0.0.1", 0)) as closed:
        port = closed.getsockname()[1]
    monkeypatch.setattr(public_link, "_WEB_PORTS", (port,))
    with pytest.raises(LinkUnreadable, match="reached"):
        read_link(f"http://news.example:{port}/")
