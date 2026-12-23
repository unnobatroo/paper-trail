"""what a download is (a pdf, an office document, a page) is decided by what came back; offline"""

import sys

import pytest
import requests
from requests.utils import get_encoding_from_headers

from paper_trail.sources import fetch as fetching
from paper_trail.sources import office
from paper_trail.sources.office import (
    DoclingMissing,
    UnsupportedFormat,
    office_format,
    read_office,
)

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def test_an_office_document_is_known_by_its_name_or_its_content_type():
    assert office_format("https://x.hu/downloads/Terv.DOCX", "") == "docx"
    assert office_format("https://x.hu/download.php?f=1", DOCX + "; charset=binary") == "docx"
    assert office_format("https://x.hu/koltsegvetes.xlsx", "application/octet-stream") == "xlsx"
    assert office_format("https://x.hu/hirek/fasor/", "text/html") is None
    assert office_format("https://x.hu/terv.pdf", "application/pdf") is None


def _serve(monkeypatch, final_url, kind, body):
    monkeypatch.setattr(fetching, "_download", lambda url, domains, may=None:
                        fetching.Download(final_url, kind, None, body))


@pytest.mark.parametrize("header, page_says, encoding", [
    ("text/html; charset=iso-8859-2", "", "iso-8859-2"),
    # no charset in the header: the page's own word for it, or its bytes, decide
    ("text/html", '<meta charset="utf-8">', "utf-8"),
    ("text/html", '<meta charset="iso-8859-2">', "iso-8859-2"),
    ("text/html", "", "utf-8"),
])
def test_a_page_keeps_its_letters_whether_or_not_its_header_names_a_charset(
        monkeypatch, header, page_says, encoding):
    text = "Józsefvárosban száz új fát ültettek, és a fűtést is felújították. " * 3
    response = requests.Response()
    response.status_code, response.url = 200, "https://x.hu/hirek/fasor/"
    response.headers["content-type"] = header
    response.encoding = get_encoding_from_headers(response.headers)  # as requests itself does
    response._content = (f"<html><head>{page_says}<title>Fasor</title></head><body><article><p>"
                         f"{text}</p></article></body></html>").encode(encoding)
    response._content_consumed = True
    monkeypatch.setattr(fetching, "safe_get", lambda url, domains, may=None: response)
    page = fetching.fetch(response.url, ["x.hu"])
    assert "Józsefvárosban száz új fát ültettek, és a fűtést" in page.text


def test_an_office_document_is_read_as_one_not_as_html(monkeypatch):
    _serve(monkeypatch, "https://x.hu/downloads/fasitas%20terv.docx", DOCX, b"PK\x03\x04")
    read = []
    monkeypatch.setattr(fetching, "read_office",
                        lambda content, fmt: read.append(fmt) or "100 fa\x00 ültetése")
    page = fetching.fetch("https://x.hu/download?id=7", ["x.hu"])
    assert read == ["docx"]
    assert page.url == "https://x.hu/download?id=7"
    assert page.title == "fasitas terv.docx"
    assert page.text == "100 fa ültetése"  # postgres can't hold a NUL
    assert not page.html


def test_a_document_that_cant_be_read_says_why(monkeypatch):
    _serve(monkeypatch, "https://x.hu/regi.doc", "application/msword", b"\xd0\xcf\x11\xe0")
    def unreadable(content, fmt):
        raise UnsupportedFormat(f"{fmt}: ConversionError: not a word file")
    monkeypatch.setattr(fetching, "read_office", unreadable)
    with pytest.raises(UnsupportedFormat, match="doc: ConversionError"):
        fetching.fetch("https://x.hu/regi.doc", ["x.hu"])


def test_a_pdf_is_known_by_its_bytes_whatever_its_address_or_type(monkeypatch):
    _serve(monkeypatch, "https://x.hu/download?id=7", "application/octet-stream", b"%PDF-1.7 ...")
    monkeypatch.setattr(fetching, "_read_pdf", lambda url, content, parser=None:
                        fetching.FetchedPage(url, "7", "a pdf's text"))
    assert fetching.fetch("https://x.hu/download?id=7", ["x.hu"]).text == "a pdf's text"


def test_without_docling_an_office_document_fails_rather_than_being_skipped(monkeypatch):
    monkeypatch.setitem(sys.modules, "docling_core.types.io", None)
    with pytest.raises(DoclingMissing, match="Docling isn't installed"):
        read_office(b"PK\x03\x04", "docx")


def test_docling_reads_a_word_document():
    pytest.importorskip("docling")
    docx = pytest.importorskip("docx")
    import io
    document = docx.Document()
    document.add_heading("Fásítási program", 1)
    document.add_paragraph("A Bérkocsis utcában 100 fát ültettünk 2025-ben.")
    buf = io.BytesIO()
    document.save(buf)
    text = read_office(buf.getvalue(), "docx")
    assert "100 fát ültettünk" in text and "Fásítási program" in text
    with pytest.raises(UnsupportedFormat, match="docx"):
        read_office(b"not a zip at all", "docx")
    assert office._converter() is office._converter()  # built once


def test_a_pdf_link_redirected_to_a_generic_download_is_still_a_pdf(monkeypatch):
    _serve(monkeypatch, "https://x.hu/download/7", "application/octet-stream",
           b"\n  %PDF-1.4 ...")
    monkeypatch.setattr(fetching, "_read_pdf", lambda url, content, parser=None:
                        fetching.FetchedPage(url, "7", "the report"))
    assert fetching.fetch("https://x.hu/report.pdf", ["x.hu"]).text == "the report"
    assert fetching._is_pdf("https://x.hu/d/7", "application/octet-stream", b"PK",
                            asked="https://x.hu/report.pdf")
    assert not fetching._is_pdf("https://x.hu/d/7", "text/html", b"<html>",
                                asked="https://x.hu/report.pdf")


def test_a_converter_that_cant_be_imported_is_docling_missing(monkeypatch):
    pytest.importorskip("docling_core")
    def broken():
        raise ImportError("docling.document_converter")
    monkeypatch.setattr(office, "_converter", broken)
    with pytest.raises(DoclingMissing, match="can't be imported"):
        read_office(b"PK", "docx")
