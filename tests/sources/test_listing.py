"""a site's own list of its pages: sitemaps and feeds, offline"""

from datetime import date
from types import SimpleNamespace

import pytest
import requests

from paper_trail.sources.fetch import linked_documents
from paper_trail.sources.sitemaps import (
    SitemapCrawler,
    list_site,
    parse,
    robots_rules,
    sitemaps_of,
)

INDEX = b"""<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<sitemap><loc>https://x.hu/wp-sitemap-posts-dontesek-1.xml</loc></sitemap>
<sitemap><loc>https://x.hu/wp-sitemap-posts-post-1.xml</loc></sitemap>
<sitemap><loc>https://evil.test/sitemap.xml</loc></sitemap>
</sitemapindex>"""
DECISIONS = b"""<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://x.hu/dontes/699-2025/</loc><lastmod>2025-06-27T10:54:01+00:00</lastmod></url>
<url><loc>https://x.hu/dontes/78-2024/</loc></url>
</urlset>"""
NEWS = b"""<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://x.hu/hirek/2026/02/udvarzolditesek/</loc></url>
<url><loc>https://x.hu/dontes/699-2025/</loc></url>
<url><loc>https://evil.test/a</loc></url>
<url><loc>https://files.x.hu/terv/</loc></url>
</urlset>"""


def _site(pages):
    asked = []

    def read(url, domains):
        asked.append(url)
        return pages.get(url)
    return read, asked


def test_robots_txt_names_the_sitemaps_else_the_usual_places_are_tried():
    read, _ = _site({"https://x.hu/robots.txt": b"User-agent: *\nSitemap: https://x.hu/wp-sitemap.xml\n"})
    assert sitemaps_of("x.hu", read) == ["https://x.hu/wp-sitemap.xml"]
    read, _ = _site({})
    assert sitemaps_of("x.hu", read) == ["https://x.hu/wp-sitemap.xml", "https://x.hu/sitemap_index.xml",
                                         "https://x.hu/sitemap.xml"]


def test_a_site_is_listed_through_its_index_each_url_once_with_its_kind_and_date():
    read, asked = _site({"https://x.hu/robots.txt": b"Sitemap: https://x.hu/wp-sitemap.xml",
                         "https://x.hu/wp-sitemap.xml": INDEX,
                         "https://x.hu/wp-sitemap-posts-dontesek-1.xml": DECISIONS,
                         "https://x.hu/wp-sitemap-posts-post-1.xml": NEWS})
    entries = list(list_site("x.hu", read, read_robots=read))
    assert [(e.url, e.kind, e.listed_on) for e in entries] == [
        # the year in the address wins over the lastmod
        ("https://x.hu/dontes/699-2025/", "dontesek", date(2025, 1, 1)),
        ("https://x.hu/dontes/78-2024/", "dontesek", date(2024, 1, 1)),
        ("https://x.hu/hirek/2026/02/udvarzolditesek/", "post", date(2026, 2, 1)),
    ]
    assert not any("evil.test" in u for u in asked)  # another site's sitemap is never read
    # nor is a subdomain's page listed: it's a site of its own, with its own robots.txt


def test_a_feed_lists_its_items_and_the_documents_they_carry():
    rss = b"""<rss><channel><item><link>https://x.hu/hir/1</link>
    <enclosure url="https://x.hu/downloads/terv.pdf" type="application/pdf"/>
    </item></channel></rss>"""
    _, entries = parse(rss, "https://x.hu/feed/")
    assert [(e.url, e.kind) for e in entries] == [("https://x.hu/hir/1", "feed"),
                                                   ("https://x.hu/downloads/terv.pdf", "document")]


def test_a_sitemap_declaring_entities_is_refused():
    assert parse(b'<!DOCTYPE x [<!ENTITY a "b">]><urlset/>', "https://x.hu/sitemap.xml") == ([], [])


def test_robots_rules_and_a_site_without_robots_txt():
    robots = b"User-agent: *\nDisallow: /admin/\nCrawl-delay: 3\n"
    read, _ = _site({"https://x.hu/robots.txt": robots})
    rules = robots_rules("x.hu", read)
    assert not rules.can_fetch("paper-trail", "https://x.hu/admin/x")
    assert rules.can_fetch("paper-trail", "https://x.hu/dontes/1/")
    assert rules.crawl_delay("paper-trail") == 3
    read, _ = _site({})
    assert robots_rules("x.hu", read).can_fetch("paper-trail", "https://x.hu/anything")
    # wildcards, as stadt-muenster.de writes them
    read, _ = _site({"https://x.hu/robots.txt":
                     b"User-agent: *\nDisallow: /suche*\nDisallow: /*?sessionid=\n"})
    rules = robots_rules("x.hu", read)
    assert not rules.can_fetch("paper-trail", "https://x.hu/suche?q=klima")
    assert not rules.can_fetch("paper-trail", "https://x.hu/rat/vorlage?sessionid=7")
    assert rules.can_fetch("paper-trail", "https://x.hu/klimaschutz/")
    # an older site serves its robots.txt over plain http only
    read, asked = _site({"http://x.hu/robots.txt": robots})
    assert not robots_rules("x.hu", read).can_fetch("paper-trail", "https://x.hu/admin/x")
    assert asked == ["https://x.hu/robots.txt", "http://x.hu/robots.txt"]


def _failing(status=None):
    """a site that answers every request with this http status, or not at all"""
    def read(url, domains):
        if status is None:
            raise requests.ConnectionError("no answer")
        raise requests.HTTPError(response=SimpleNamespace(status_code=status))
    return read


@pytest.mark.parametrize("status", [None, 503, 429])
def test_a_site_whose_robots_txt_cant_be_read_is_left_alone(status):
    with pytest.raises(requests.ConnectionError, match="nothing on the site was read"):
        robots_rules("x.hu", _failing(status))
    with pytest.raises(requests.ConnectionError, match="nothing on the site was read"):
        list(list_site("x.hu", lambda *_: pytest.fail("read a sitemap"), _failing(status)))


def test_no_robots_txt_over_http_doesnt_excuse_a_failure_over_https():
    def read(url, domains):
        return _failing(503 if url.startswith("https") else 404)(url, domains)
    with pytest.raises(requests.ConnectionError):
        robots_rules("x.hu", read)


def test_a_robots_txt_too_big_to_read_is_not_taken_for_a_missing_one(monkeypatch):
    def get(url, domains):
        if url.startswith("http:"):
            _failing(404)(url, domains)
        return SimpleNamespace(raise_for_status=lambda: None, close=lambda: None,
                               iter_content=lambda _: [b"x" * (25 * 1024 * 1024 + 1)])
    monkeypatch.setattr("paper_trail.sources.sitemaps.safe_get", get)
    with pytest.raises(requests.ConnectionError):
        robots_rules("x.hu")


def test_a_site_that_says_it_has_no_robots_txt_may_be_read():
    assert robots_rules("x.hu", _failing(404)).can_fetch("paper-trail", "https://x.hu/anything")


def _web(monkeypatch, pages):
    """the crawler's web: an address gives its bytes or its http status, 404 when not listed"""
    asked = []

    def get(url, domains):
        asked.append(url)
        page = pages.get(url, 404)
        if isinstance(page, int):
            _failing(page)(url, domains)
        return SimpleNamespace(raise_for_status=lambda: None, iter_content=lambda _: [page])
    monkeypatch.setattr("paper_trail.sources.sitemaps.safe_get", get)
    return asked


def test_an_evidence_search_skips_a_site_whose_robots_txt_cant_be_read(monkeypatch):
    # a.hu's sitemap names one of b.hu's: that doesn't get b.hu read either
    asked = _web(monkeypatch, {
        "https://a.hu/robots.txt": b"Sitemap: https://a.hu/index.xml",
        "https://a.hu/index.xml": b"<sitemapindex><sitemap><loc>https://a.hu/docs.xml</loc>"
                                  b"</sitemap><sitemap><loc>https://b.hu/sitemap.xml</loc>"
                                  b"</sitemap></sitemapindex>",
        "https://a.hu/docs.xml": b"<urlset><url><loc>https://a.hu/terv.pdf</loc></url></urlset>",
        "https://b.hu/robots.txt": 503,
        "https://b.hu/sitemap.xml": b"<urlset><url><loc>https://b.hu/x.pdf</loc></url></urlset>",
    })
    warnings = []
    found = SitemapCrawler().discover(["b.hu", "a.hu"], warnings.append)
    assert [source.url for source in found] == ["https://a.hu/terv.pdf"]
    assert [url for url in asked if "//b.hu/" in url] == [
        "https://b.hu/robots.txt", "http://b.hu/robots.txt"]
    [warning] = warnings
    assert "b.hu's robots.txt couldn't be read" in warning


def test_an_evidence_search_reads_the_usual_sitemaps_of_a_site_without_robots_txt(monkeypatch):
    _web(monkeypatch, {"https://b.hu/sitemap.xml":
                       b"<urlset><url><loc>https://b.hu/x.pdf</loc></url></urlset>"})
    found = SitemapCrawler().discover(["b.hu"], pytest.fail)
    assert [source.url for source in found] == ["https://b.hu/x.pdf"]


def test_a_page_lists_the_documents_it_links_each_once():
    html = """<a href="/downloads/beszamolo.pdf?ver=1">Beszámoló</a>
    <a href='/downloads/beszamolo.pdf?ver=1'>again</a>
    <a href="https://x.hu/terv.docx">Terv</a> <a href="/hirek/">news</a>
    <a href="/download.php?f=1">not a document by its name</a>"""
    assert linked_documents(html, "https://x.hu/oldal/") == (
        "https://x.hu/downloads/beszamolo.pdf?ver=1", "https://x.hu/terv.docx")


def test_an_address_dates_a_page_before_its_lastmod_does():
    from paper_trail.sources.sitemaps import _date
    moved = "2023-05-01T00:00:00+00:00"  # the cms move stamped every page
    assert _date(moved, "https://x.hu/dontes/1-1990-rendelet/") == date(1990, 1, 1)
    assert _date(moved, "https://x.hu/hirek/2026/02/fasor/") == date(2026, 2, 1)
    assert _date(moved, "https://x.hu/projekt/zold-ut/") == date(2023, 5, 1)
    # a round number is a count, not a year: 2,000 trees aren't from 2000
    assert _date(moved, "https://x.hu/hirek/2000-fa-ultetese/") == date(2023, 5, 1)
    # after a decision's number it's the year
    assert _date(moved, "https://x.hu/dontes/1-2000-rendelet/") == date(2000, 1, 1)
    # a year still to come is a deadline, not the page's date
    later = date.today().year + 1
    assert _date(moved, f"https://x.hu/palyazat/fasor-{later}/") == date(2023, 5, 1)
    assert _date(moved, f"https://x.hu/hirek/{later}/01/terv/") == date(2023, 5, 1)


def test_tag_category_and_author_sitemaps_are_not_content():
    urls = b'<urlset><url><loc>https://x.hu/tag/fa/</loc></url></urlset>'
    assert parse(urls, "https://x.hu/wp-sitemap-taxonomies-post_tag-1.xml") == ([], [])
    assert parse(urls, "https://x.hu/category-sitemap.xml") == ([], [])
    assert parse(urls, "https://x.hu/wp-sitemap-posts-post-1.xml")[1]


def test_a_site_map_is_mostly_links_and_an_article_is_not():
    from paper_trail.sources.fetch import link_share
    site_map = "<ul>" + "".join(f'<li><a href="/p{i}/">Oldal {i} címe</a></li>' for i in range(50))
    article = ("<script>var a = '<a>not text</a>';</script><h1>Fasor</h1><p>" + "Negyven fát "
               "ültettünk a Népszínház utcában. " * 20 + '<a href="/hirek/">Hírek</a></p>')
    assert link_share(site_map + "</ul><p>Honlaptérkép</p>") > 0.9
    assert link_share(article) < 0.05
    assert link_share("") == 0


def test_a_declaration_is_refused_in_any_encoding():
    bomb = '<?xml version="1.0" encoding="utf-16"?><!DOCTYPE x [<!ENTITY a "b">]><urlset/>'
    assert parse(bomb.encode("utf-16"), "https://x.hu/sitemap.xml") == ([], [])
    plain = '<?xml version="1.0" encoding="utf-16"?><urlset><url><loc>https://x.hu/a/</loc></url></urlset>'
    assert [e.url for e in parse(plain.encode("utf-16"), "https://x.hu/sitemap.xml")[1]] == [
        "https://x.hu/a/"]


def test_an_atom_entry_lists_its_page_not_its_self_link_and_documents_keep_their_own_date():
    atom = b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry>
    <link rel="alternate" href="https://x.hu/hir/2025/06/fasor/"/>
    <link rel="self" href="https://x.hu/wp-json/hir/1"/>
    <link rel="enclosure" href="/downloads/2020/04/terv.pdf"/>
    <updated>2025-06-27T10:00:00Z</updated></entry></feed>"""
    _, entries = parse(atom, "https://x.hu/feed/atom/")
    assert [(e.url, e.kind, e.listed_on) for e in entries] == [
        ("https://x.hu/hir/2025/06/fasor/", "feed", date(2025, 6, 1)),
        # the 2020 report a 2025 post carries is from 2020
        ("https://x.hu/downloads/2020/04/terv.pdf", "document", date(2020, 4, 1))]


def test_a_link_into_a_document_still_lists_the_document():
    html = ('<a href="/downloads/beszamolo.pdf#page=2">p. 2</a>'
            ' <a href="/downloads/beszamolo.pdf">all</a>')
    assert linked_documents(html, "https://x.hu/") == ("https://x.hu/downloads/beszamolo.pdf",)


@pytest.mark.parametrize("words", ["<p>A döntés.</p>", ""])
def test_a_cover_lists_its_other_documents_but_not_the_one_it_shows(words):
    from paper_trail.sources import fetch
    from tests.sources.pdfs import make_pdf

    html = (f"<html><body><main>{words}<iframe src='b.pdf'></iframe><a href='a.pdf'></a>"
            "<a href='b.pdf'></a></main></body></html>")
    # the page has moved: its links are relative to its new address
    moved = fetch.Download("https://x.hu/uj/1/", "text/html", "utf-8", html.encode())
    page = fetch.read("https://x.hu/1/", moved, None,
                      lambda url: fetch.Download(url, "application/pdf", None,
                                                 make_pdf(["Plant 200 trees"])))
    assert "Plant 200 trees" in page.text
    assert page.url == "https://x.hu/1/" and page.documents == ("https://x.hu/uj/1/a.pdf",)


def test_a_redirect_is_followed_only_where_robots_txt_allows(monkeypatch):
    import pytest
    import requests

    from paper_trail.sources import fetch

    class _Redirect:
        is_redirect, is_permanent_redirect = True, False
        headers = {"Location": "/private/titok.pdf"}

        def close(self):
            pass

    asked, got = [], []
    public = [(0, 0, 0, "", ("1.1.1.1", 0))]
    monkeypatch.setattr(fetch.socket, "getaddrinfo", lambda host, port: public)
    monkeypatch.setattr(fetch.requests, "get", lambda url, **kw: got.append(url) or _Redirect())

    def may(url):
        asked.append(url)
        return not url.endswith("titok.pdf")

    with pytest.raises(requests.RequestException, match="robots"):
        fetch.safe_get("https://x.hu/dontes/1/", {"x.hu"}, may)
    # the first url is the caller's to check; the redirect is asked about and never requested
    assert asked == ["https://x.hu/private/titok.pdf"] and got == ["https://x.hu/dontes/1/"]


def test_a_sitemap_s_kind_from_its_name_or_typo3_s_query():
    from paper_trail.sources.sitemaps import _kind
    assert _kind("https://x.de/wp-sitemap-posts-post-1.xml") == "post"
    assert _kind("https://x.de/news_sitemap.xml") == "news"
    assert _kind("https://x.de/startseite/sitemap.xml?sitemap=pages&cHash=d1") == "pages"
    assert _kind("https://x.de/startseite/sitemap.xml?page=1&sitemap=news&cHash=a9") == "news"
    assert _kind("https://x.de/sitemap.xml") == ""


# a mistyped address a site can carry: python refuses to read it as a url
BAD = "http://[x/a.pdf"


def test_a_malformed_link_costs_only_itself_not_the_page():
    from paper_trail.sources.fetch import _read_html

    text = "<p>" + "Az önkormányzat száz fát ültetett. " * 9 + "</p>"
    page = _read_html("https://x.hu/a/", f"<html><body><main>{text}<a href='{BAD}'>1</a>"
                                         "<a href='/b.pdf'>2</a></main></body></html>", "https://x.hu/a/")
    assert "száz fát" in page.text and page.documents == ("https://x.hu/b.pdf",)


def test_a_page_s_text_leaves_out_what_is_around_it():
    from paper_trail.sources.fetch import _read_html

    text = "<p>" + "Az önkormányzat száz fát ültetett. " * 9 + "</p>"
    page = _read_html("https://x.hu/a/", f"""<html><body>
        <header><p>Józsefváros honlapja, a kerület hírei minden nap</p></header>
        <main><header><p>A fasor 2025-ben készült el</p></header>
        <p><i class="material-icons">event_available</i> 2025. május 7.</p>{text}</main>
        <div id="cookie-notice"><p>Weboldalainkon sütiket használunk a jobb élményért.</p></div>
        <div role="dialog"><p>Iratkozzon fel a hírlevelünkre még ma!</p></div>
        <footer><p>Ügyfélszolgálat: hétfőtől péntekig, nyolctól négyig</p></footer>
        </body></html>""", "https://x.hu/a/")
    assert "száz fát" in page.text and "2025. május 7." in page.text
    assert "A fasor 2025-ben készült el" in page.text  # an article's own header is content
    for around in ("honlapja", "event_available", "sütiket", "hírlevelünkre", "Ügyfélszolgálat"):
        assert around not in page.text


@pytest.mark.parametrize("page_tag", ["html", "html class='modal'"])
def test_a_notice_inside_the_article_s_wrapper_does_not_cost_the_article(page_tag):
    from paper_trail.sources.fetch import _read_html

    # the wrapper holds most of the text, but not once its notice is gone
    notice = f"<div id='cookie-notice'><p>{'Weboldalunk sütiket használ. ' * 7}</p></div>"
    article = f"<div id='content'><p>{'Az önkormányzat száz fát ültetett. ' * 9}</p></div>"
    beside = f"<div><p>{'Hívja az ügyfélszolgálatot bármikor. ' * 10}</p></div>"
    page = _read_html("https://x.hu/a/", f"<{page_tag}><body><header>{notice}{article}</header>"
                      f"{beside}</body></html>", "https://x.hu/a/")
    assert page is not None and "száz fát" in page.text and "sütiket" not in page.text


def test_a_page_keeps_its_text_when_everything_looks_like_its_surroundings():
    from paper_trail.sources.fetch import _read_html

    # none holds half of the text, so each is dropped, and nothing would be left
    around = (f"<header><p>{'Józsefváros honlapja, a kerület hírei. ' * 9}</p></header>"
              f"<div class='has-cookie-bar'><div id='content'><p>"
              f"{'Az önkormányzat száz fát ültetett. ' * 9}</p></div></div>"
              f"<div role='dialog'><p>{'Iratkozzon fel a hírlevelünkre még ma! ' * 9}</p></div>")
    page = _read_html("https://x.hu/a/", f"<html><body>{around}</body></html>", "https://x.hu/a/")
    assert page is not None and "száz fát" in page.text


@pytest.mark.parametrize("wrapper", ["<div class='has-cookie-bar'>{}</div>",
                                     "<div class='modal'>{}</div>", "<header>{}</header>"])
def test_a_wrapper_with_most_of_the_page_s_text_is_not_its_surroundings(wrapper):
    from paper_trail.sources.fetch import _read_html

    article = "<div id='content'><p>" + "Az önkormányzat száz fát ültetett. " * 9 + "</p></div>"
    # what is left beside the wrapper must not pass for the page, nor a script count as its text
    beside = "<div><p>" + "Hívja az ügyfélszolgálatot bármikor. " * 5 + "</p></div>"
    script = f"<script>{'var a = 1;' * 900}</script>"
    page = _read_html("https://x.hu/a/", f"<html><body>{wrapper.format(article)}{beside}{script}"
                      "</body></html>", "https://x.hu/a/")
    assert page is not None and "száz fát" in page.text


@pytest.mark.parametrize("wrapper", ["<div class='has-cookie-bar'>{}</div>",
                                     "<div role='dialog'>{}</div>"])
@pytest.mark.parametrize("article", ["<div id='content'><h1>Fásítás</h1>{}</div>",
                                     "<main>{}</main>"])
def test_a_short_article_with_a_heading_or_main_is_not_a_notice(wrapper, article):
    from paper_trail.sources.fetch import _read_html

    article = article.format("<p>Az önkormányzat száz fát ültetett.</p>")
    beside = "<div><p>" + "Hívja az ügyfélszolgálatot bármikor. " * 12 + "</p></div>"
    page = _read_html("https://x.hu/a/", f"<html><body>{wrapper.format(article)}{beside}"
                      "</body></html>", "https://x.hu/a/")
    assert page is not None and "száz fát" in page.text


def test_a_malformed_viewer_address_leaves_the_page_as_it_is(monkeypatch):
    from paper_trail.sources import fetch

    html = f"<html><body><main><p>A döntés.</p><iframe src='{BAD}'></iframe></main></body></html>"
    monkeypatch.setattr(fetch, "_download", lambda url, domains, may=None:
                        fetch.Download(url, "text/html", "utf-8", html.encode()))
    assert "A döntés." in fetch.fetch("https://x.hu/a/", ["x.hu"]).text


@pytest.mark.parametrize("listing", [
    f"<urlset><url><loc>{BAD}</loc></url><url><loc>https://x.hu/b</loc></url></urlset>",
    f"<rss><channel><item><link>{BAD}</link></item>"
    "<item><link>https://x.hu/b</link></item></channel></rss>",
    f"<rss><channel><item><link>https://x.hu/b</link><enclosure url='{BAD}'/></item>"
    "</channel></rss>",
])
def test_a_malformed_address_in_a_sitemap_or_feed_leaves_the_rest(listing):
    _, entries = parse(listing.encode(), "https://x.hu/list.xml")
    assert [e.url for e in entries] == ["https://x.hu/b"]


def test_a_malformed_sitemap_address_leaves_the_other_sitemaps():
    def read(url, domains):
        if url.endswith("robots.txt"):
            return f"Sitemap: {BAD}\nSitemap: https://x.hu/index.xml".encode()
        if url.endswith("index.xml"):
            return (f"<sitemapindex><sitemap><loc>{BAD}</loc></sitemap><sitemap>"
                    "<loc>https://x.hu/s.xml</loc></sitemap></sitemapindex>").encode()
        return b"<urlset><url><loc>https://x.hu/b</loc></url></urlset>"
    assert [e.url for e in list_site("x.hu", read, read)] == ["https://x.hu/b"]


def test_a_malformed_address_is_on_no_site():
    from paper_trail.sources.web_search import allowed, host_of

    # a search result or a council paper's file: it's left out, the others still count
    assert not allowed(BAD, ["x.hu"]) and host_of(BAD) == ""


def test_a_redirect_to_a_malformed_address_is_a_failed_download(monkeypatch):
    from paper_trail.sources import fetch

    answer = SimpleNamespace(is_redirect=True, is_permanent_redirect=False,
                             headers={"Location": BAD}, close=lambda: None)
    monkeypatch.setattr(fetch.socket, "getaddrinfo",
                        lambda host, port: [(0, 0, 0, "", ("1.1.1.1", 0))])
    monkeypatch.setattr(fetch.requests, "get", lambda url, **kw: answer)
    assert fetch.fetch("https://x.hu/a/", ["x.hu"]) is None


def test_a_host_name_that_cant_exist_is_a_failed_download():
    from paper_trail.sources import fetch

    # two dots in a row: python refuses the name before asking any dns server
    assert fetch.fetch("https://a..x.hu/b", ["x.hu"]) is None
