"""office documents (Word, Excel, PowerPoint, OpenDocument) as text, through Docling

a council's site links its decisions' annexes as .docx and .xlsx as often as .pdf. Docling (the
`parsing` extra, already in the worker image) reads them; without it, or for a file it can't
read, the document is unsupported: skipped with the reason, never retried, never a crash.
Docling missing is the deployment's fault, not the document's: that fails, and is retried
"""

from __future__ import annotations

import io
import threading
from functools import cache
from urllib.parse import urlsplit

# file extension -> Docling's input format name
_EXTENSIONS = {
    "docx": "docx", "doc": "doc", "rtf": "rtf", "odt": "odt",
    "xlsx": "xlsx", "xls": "xls", "ods": "ods", "csv": "csv",
    "pptx": "pptx", "ppt": "ppt", "odp": "odp",
}
# content type -> the same, for an address that doesn't end in one
_TYPES = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/msword": "doc",
    "application/rtf": "rtf",
    "application/vnd.oasis.opendocument.text": "odt",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.oasis.opendocument.spreadsheet": "ods",
    "text/csv": "csv",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.oasis.opendocument.presentation": "odp",
}


class UnsupportedFormat(Exception):
    """a document Docling can't read: skipped, with the reason, not retried"""


class DoclingMissing(RuntimeError):
    """no `parsing` extra here: the document fails, so it's read once Docling is installed"""


def office_format(url: str, content_type: str) -> str | None:
    """the office format of a download, by its final address or its content type"""
    name = urlsplit(url).path.rsplit("/", 1)[-1].lower()
    ext = name.rsplit(".", 1)[-1] if "." in name else ""
    return _EXTENSIONS.get(ext) or _TYPES.get(content_type.split(";", 1)[0].strip().lower())


# one converter, shared: the evidence search reads pages on several threads
_LOCK = threading.Lock()


@cache
def _converter():
    """one Docling converter for the process: building one loads its pipelines"""
    from docling.document_converter import DocumentConverter
    return DocumentConverter()


def read_office(content: bytes, fmt: str) -> str:
    """the document's text as markdown; UnsupportedFormat when it can't be read here"""
    try:
        from docling_core.types.io import DocumentStream
    except ImportError as exc:  # no `parsing` extra
        raise DoclingMissing(f"{fmt}: Docling isn't installed (the parsing extra)") from exc
    stream = DocumentStream(name=f"source.{fmt}", stream=io.BytesIO(content))
    try:
        converter = _converter()
    except ImportError as exc:  # half an install is no install: retried once it's whole
        raise DoclingMissing(f"{fmt}: Docling's converter can't be imported ({exc})") from exc
    try:
        with _LOCK:
            text = converter.convert(stream).document.export_to_markdown()
    except Exception as exc:  # docling raises many kinds; any of them means "can't read it"
        raise UnsupportedFormat(f"{fmt}: {type(exc).__name__}: {exc}"[:300]) from exc
    if not text.strip():
        raise UnsupportedFormat(f"{fmt}: no text in it")
    return text
