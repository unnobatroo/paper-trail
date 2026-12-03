"""a site's own list of its pages: sitemaps and feeds, offline"""

from datetime import date

from paper_trail.sources.fetch import linked_documents
from paper_trail.sources.sitemaps import list_site, parse, robots_rules, sitemaps_of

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
    entries = list(list_site("x.hu", read))
    assert [(e.url, e.kind, e.listed_on) for e in entries] == [
        # the year in the address wins over the lastmod
        ("https://x.hu/dontes/699-2025/", "dontesek", date(2025, 1, 1)),
        ("https://x.hu/dontes/78-2024/", "dontesek", date(2024, 1, 1)),
        ("https://x.hu/hirek/2026/02/udvarzolditesek/", "post", date(2026, 2, 1)),
    ]
    assert not any("evil.test" in u for u in asked)  # another site's sitemap is never read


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
