"""fetch + read allowlisted official pages and pdfs

not a crawler: a url from search or the registry, downloaded once, plain text out.
html via trafilatura, pdfs via the parsers
"""

from __future__ import annotations

import html
import ipaddress
import re
import socket
from collections.abc import Callable, Collection
from dataclasses import dataclass
from datetime import date
from typing import NamedTuple
from urllib.parse import unquote, urlsplit

import charset_normalizer
import lxml.html
import requests
import trafilatura
from lxml import etree  # ty: ignore[missing-module-member]  compiled, ships no types

from .office import office_format, read_office
from .parsers import PypdfDocumentParser
from .web_search import allowed, full_address

HEADERS = {"User-Agent": "paper-trail/0.1 (municipal evidence research)"}
_TIMEOUT = 30
MAX_BYTES = 25 * 1024 * 1024  # biggest strategy pdfs are ~10mb
# a page this short that shows one document is that document's cover: a council decision's
# page is its title, the decision itself is the pdf in the viewer
_COVER_CHARS = 1500
# an html page with less text than this is a cookie banner and a heading: a job ad taken down, an
# award notice, a newsletter stub. on jozsefvaros.hu every page under 400 characters was one of
# those, and real content starts above 1,000. a short pdf is still a document: it's kept
MIN_PAGE_CHARS = 400
# a document a page shows rather than merely links: a pdf viewer's file, an iframe, an embed
_SHOWN_DOCUMENT = re.compile(
    r"""(?:viewer\.html\?file=|<(?:iframe|embed)\b[^>]*?\ssrc=["']|<object\b[^>]*?\sdata=["'])"""
    r"""([^"'\s>]+?\.pdf(?:\?[^"'\s>#]*)?)(?=[#"'\s>]|$)""", re.I)
_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)


@dataclass
class FetchedPage:
    url: str
    title: str
    text: str
    published_on: date | None = None
    # the documents (pdf, docx, …) an html page links, as absolute urls: what a sitemap doesn't
    # list, a site's reports and proposals, is usually one link away from a page it does
    documents: tuple[str, ...] = ()
    # mostly links: a site map, an index of news or decisions. it leads to content, it isn't
    # content itself, and its titles half-match every commitment
    navigation: bool = False
    # read from an html page (not a document): only a page can be a near-empty shell
    html: bool = False
    # an html page's text with what is around it: a passage saved before pages were cleaned may
    # quote that
    whole_text: str = ""

    def __post_init__(self):
        # postgres text can't hold a NUL, and a converted document sometimes carries one
        self.title = self.title.replace("\x00", "")
        self.text = self.text.replace("\x00", "")


class Download(NamedTuple):
    """what came back for a url"""
    url: str  # the final one, after redirects
    content_type: str
    charset: str | None  # as declared, which may be wrong or missing
    content: bytes


_GENERIC = ("", "application/octet-stream", "binary/octet-stream", "application/download",
            "application/force-download")


def is_pdf(url: str, content_type: str, content: bytes, asked: str = "") -> bool:
    """a pdf by its bytes (pypdf allows whitespace before the signature), its content type or
    its final address; the address asked for counts when what came back doesn't say"""
    kind = content_type.split(";", 1)[0].strip().lower()
    return (content[:1024].lstrip().startswith(b"%PDF-") or kind == "application/pdf"
            or urlsplit(url).path.lower().endswith(".pdf")
            or (kind in _GENERIC and urlsplit(asked).path.lower().endswith(".pdf")))


def fetch(url: str, allowed_domains: Collection[str], parser=None,
          may: Callable[[str], bool] | None = None) -> FetchedPage | None:
    """fetch one allowlisted url, None if unreadable or off-list; an office document this
    deployment can't read raises office.UnsupportedFormat or DoclingMissing. a short page that
    shows one document (a decision's page and its pdf) comes back as one page: its words, then the
    document's. `may(url)` is asked before that second request: a crawler's robots.txt rules and
    crawl delay hold for it too
    """
    def shown(address: str) -> Download | None:
        return _download(address, allowed_domains, may) if may is None or may(address) else None

    got = _download(url, allowed_domains, may)
    return read(url, got, parser, shown) if got is not None else None


def read(url: str, got: Download, parser,
         shown: Callable[[str], Download | None]) -> FetchedPage | None:
    """the text of what came back for `url`, None if it has none. `shown` downloads the document
    a short page shows"""
    # what came back decides, not the address asked for: "/download?id=7" redirects to a pdf
    if is_pdf(got.url, got.content_type, got.content, asked=url):
        return _read_pdf(url, got.content, parser)
    if fmt := office_format(got.url, got.content_type):
        name = urlsplit(got.url).path.rsplit("/", 1)[-1]
        return FetchedPage(url=url, title=unquote(name), text=read_office(got.content, fmt))
    markup = _decode(got.content, got.charset)
    # its links are relative to where it was found, after any redirect
    page = _read_html(url, markup, got.url)
    if page is not None and len(page.text) >= _COVER_CHARS:
        return page
    document = _shown_document(markup, got.url, parser, shown)
    if document is None:
        return page
    return _cover_with_document(url, markup, got.url, page, document)


def _shown_document(markup: str, base: str, parser,
                    shown: Callable[[str], Download | None]) -> FetchedPage | None:
    """the pdf a page shows in a viewer, downloaded and read. None when it shows none, or several,
    or this one can't be had"""
    # a viewer's own url carries the document as file=…; the document keeps its own query (a
    # token, a version)
    urls = {found for m in _SHOWN_DOCUMENT.findall(markup)
            if (found := full_address(base, html.unescape(unquote(m)).split("file=", 1)[-1]))
            is not None}
    if len(urls) != 1:
        return None
    url = urls.pop()
    got = shown(url)
    if got is None or not is_pdf(got.url, got.content_type, got.content, asked=url):
        return None
    return _read_pdf(url, got.content, parser)


def _cover_with_document(url: str, markup: str, base: str, page: FetchedPage | None,
                         document: FetchedPage) -> FetchedPage:
    """one page: the cover's words, then the document's. the other documents the cover links stay
    listed; the one it shows is read here already"""
    shown = document.url.split("#", 1)[0]
    others = tuple(d for d in linked_documents(markup, base) if d != shown)
    if page is None:  # a cover with no text of its own: the document under the page's title
        found = _TITLE.search(markup)
        title = html.unescape(found.group(1)).strip() if found else ""
        return FetchedPage(url=url, title=title or document.title, text=document.text,
                           documents=others)
    return FetchedPage(url=url, title=page.title, text=f"{page.text}\n\n{document.text}",
                       published_on=page.published_on, documents=others,
                       whole_text=f"{page.whole_text}\n\n{document.text}")


def _download(url: str, allowed_domains: Collection[str],
              may: Callable[[str], bool] | None = None) -> Download | None:
    """an allowlisted url; None if it's off-list or unreadable"""
    if not allowed(url, allowed_domains):
        return None
    try:
        resp = safe_get(url, allowed_domains, may)
    except requests.RequestException:
        return None
    # streamed, so close it ourselves or a 404 leaks the socket
    with resp:
        try:
            resp.raise_for_status()
            content = read_capped(resp)
        except requests.RequestException:
            return None
    # redirects get followed, so recheck the allowlist on the final url
    if content is None or not allowed(resp.url, allowed_domains):
        return None
    return received(resp, content)


def received(resp: requests.Response, content: bytes) -> Download:
    content_type = resp.headers.get("content-type", "")
    # for text without a declared charset, requests answers latin-1 whatever the page is in
    charset = resp.encoding if "charset" in content_type.lower() else None
    return Download(resp.url, content_type, charset, content)


def _decode(content: bytes, declared: str | None) -> str:
    """declared charset if python knows it, else let charset_normalizer guess.
    a bogus header shouldn't sink the whole search
    """
    if declared:
        try:
            return content.decode(declared, errors="replace")
        except LookupError:
            pass
    best = charset_normalizer.from_bytes(content).best()
    return str(best) if best is not None else content.decode("utf-8", errors="replace")


def read_capped(resp: requests.Response, limit: int = MAX_BYTES) -> bytes | None:
    """body up to `limit` bytes, None past it, a runaway download shouldn't pin a worker"""
    buf = bytearray()
    for chunk in resp.iter_content(64 * 1024):
        buf += chunk
        if len(buf) > limit:
            resp.close()
            return None
    return bytes(buf)


def _read_pdf(url: str, content: bytes, parser=None) -> FetchedPage | None:
    try:
        text = (parser or PypdfDocumentParser()).parse(content).markdown
    except Exception:
        return None
    if not text.strip():
        return None
    name = url.rsplit("/", 1)[-1].split("?")[0]
    return FetchedPage(url=url, title=name, text=text)


# what a page shows around its content, by its markup, so it holds in every language: icon fonts
# (their text is the icon's name), cookie notices, dialogs, menus, and the page's header and footer.
_AROUND = [
    "//*[contains(@class, 'material-icons') or contains(@class, 'material-symbols')]",
    "//*[self::div or self::section or self::aside or self::dialog]"
    "[contains(@id, 'cookie') or contains(@class, 'cookie')"
    " or contains(@id, 'gdpr') or contains(@class, 'gdpr')][not(.//main or .//article or .//h1)]",
    "//*[@role='dialog' or @aria-modal='true'"
    " or contains(concat(' ', normalize-space(@class), ' '), ' modal ')]"
    "[not(.//main or .//article or .//h1)]",
    "//nav | //*[@role='navigation'] | //footer[not(ancestor::main or ancestor::article)]"
    " | //*[@role='contentinfo'] | //header[not(ancestor::main or ancestor::article)]",
]


def _main_text(html: str) -> str:
    """what the page says, without what is around it. an element that holds at least half of the
    page's text is its content, however it is marked"""
    tree = _tree(html)
    length = int(tree.xpath("string-length(normalize-space())"))
    # one expression: all of it is chosen before anything is dropped, so nothing shrinks meanwhile
    around = f"({' | '.join(_AROUND)})[string-length(normalize-space()) * 2 < {length}]"
    return trafilatura.extract(tree, prune_xpath=around) or ""


def _read_html(url: str, html: str, base: str) -> FetchedPage | None:
    # htmldate chokes on junk dates (+25:00 lol), a bad date shouldn't cost the page
    try:
        meta = trafilatura.extract_metadata(html)
    except Exception:
        meta = None
    try:
        whole_text = trafilatura.extract(html) or ""
        # all of it when nothing else is left: its linked documents still count
        text = _main_text(html) or whole_text
    except Exception:
        return None
    if not text.strip():
        return None
    published = None
    if meta and meta.date:
        try:
            published = date.fromisoformat(meta.date)
        except (ValueError, TypeError):
            published = None
    return FetchedPage(
        url=url,
        title=meta.title if meta and meta.title else url,
        text=text,
        published_on=published,
        documents=linked_documents(html, base),
        navigation=link_share(html) > 0.5,
        html=True,
        whole_text=whole_text,
    )


def _tree(markup: str) -> lxml.html.HtmlElement:
    """the page without what a reader never sees: scripts, styles, templates and comments"""
    # str with an encoding declaration is refused, bytes aren't
    parser = lxml.html.HTMLParser(encoding="utf-8")
    tree = lxml.html.document_fromstring(markup.encode() or b"<html/>", parser=parser)
    etree.strip_elements(tree, "script", "style", "template", etree.Comment, with_tail=False)
    return tree


def _visible(element: lxml.html.HtmlElement) -> int:
    """how many characters of text it shows, runs of whitespace counted as one"""
    return len(" ".join(" ".join(element.itertext()).split()))


def link_share(markup: str) -> float:
    """how much of a page's visible text is link text: a site map is nearly all links (0.94 on
    jozsefvaros.hu's), an article a few percent"""
    tree = _tree(markup)
    return sum(_visible(a) for a in tree.iter("a")) / max(_visible(tree), 1)


_DOCUMENT = re.compile(r"\.(pdf|docx?|xlsx?|odt|ods|rtf)$", re.I)


def linked_documents(markup: str, base: str) -> tuple[str, ...]:
    """the documents a page links, each once, in page order"""
    # a fragment (report.pdf#page=2) points into the document, not at another one
    links = (full_address(base, href.strip()) for href in _tree(markup).xpath("//@href"))
    urls = (link.split("#", 1)[0] for link in links if link)
    return tuple(dict.fromkeys(u for u in urls if _DOCUMENT.search(urlsplit(u).path)))


def safe_get(url: str, domains: Collection[str],
             may: Callable[[str], bool] | None = None) -> requests.Response:
    """get an allowlisted url, following redirects only to allowlisted public hosts. `may(url)`
    is asked before each redirect is followed (a crawler's robots.txt and crawl delay); the first
    url is the caller's to check"""
    for hop in range(6):
        if not allowed(url, domains):
            raise requests.RequestException("off-domain source redirect")
        if hop and may is not None and not may(url):
            raise requests.RequestException("robots.txt disallows the redirect")
        host = urlsplit(url).hostname
        try:
            addresses = socket.getaddrinfo(host, None)
        except (OSError, UnicodeError) as exc:  # unicode: not a possible name ("a..x.hu")
            raise requests.RequestException("source DNS failed") from exc
        if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):
            raise requests.RequestException("source resolves to a private address")
        response = requests.get(url, headers=HEADERS, timeout=_TIMEOUT,
                                stream=True, allow_redirects=False)
        if response.is_redirect or response.is_permanent_redirect:
            following = full_address(url, response.headers.get("Location", ""))
            response.close()
            if following is None:
                raise requests.RequestException("malformed redirect")
            url = following
        else:
            return response
    raise requests.RequestException("too many source redirects")
