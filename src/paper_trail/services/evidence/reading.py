"""step 2: read the pages we found, and store them in pieces that can be searched by meaning

each page is downloaded once and indexed once. later searches reuse both
"""

from __future__ import annotations

from collections.abc import Callable, Collection
from concurrent.futures import ThreadPoolExecutor

from ...ml.embeddings import EmbeddingProvider
from ...repositories.index import PostgresPageStore, PostgresVectorIndex
from ...sources.chunking import structure_chunks
from ...sources.fetch import FetchedPage
from ...sources.office import DoclingMissing, UnsupportedFormat
from .finding import Sources
from .run import Run

# how long one piece of a page is, in characters. longer pieces did better in our tests
CHUNK_CHARS = 2400
# neighbouring pieces share some text, so that a sentence on the edge isn't cut in two
_CHUNK_OVERLAP = 400
# only a broken file is longer than this. real documents are read in full
MAX_PAGE_CHARS = 4_000_000


class PageReader:
    def __init__(self, fetch: Callable[..., FetchedPage | None], pages: PostgresPageStore,
                 index: PostgresVectorIndex, embedder: EmbeddingProvider,
                 downloads_at_once: int = 2, max_page_chars: int = MAX_PAGE_CHARS):
        self._fetch = fetch
        self._pages = pages
        self._index = index
        self._embedder = embedder
        self._downloads_at_once = max(1, downloads_at_once)
        self._max_page_chars = max_page_chars

    def read_all(self, urls: list[str], sources: Sources, run: Run) -> list[FetchedPage]:
        """the pages that could be read. a warning says how many couldn't"""
        run.say(f"Found {len(urls)} official pages to check — reading them…")
        # several at once, so that one slow server doesn't hold up the rest
        with ThreadPoolExecutor(max_workers=self._downloads_at_once) as pool:
            results = list(pool.map(lambda url: self._read_saved(url, sources), urls))
        pages = [page for page in results if page is not None]
        if len(pages) < len(urls):
            run.warn(f"{len(urls) - len(pages)} of the {len(urls)} pages found couldn't "
                     "be read, so this search may have missed something.")
        # pages were found but none could be read: no answer, even if the search engine was up
        run.answered = bool(pages) or (run.answered and not urls)
        run.say(f"Read {len(pages)} pages — indexing their text…")
        return pages

    def _read_saved(self, url: str, sources: Sources) -> FetchedPage | None:
        """a page from our own copy, or downloaded and saved"""
        saved = self._pages.get(url)
        if saved is not None:
            return saved
        try:
            page = self._fetch(url, sources.domains)
        except (UnsupportedFormat, DoclingMissing):  # a kind of document we can't read
            return None
        if page is None:
            return None
        page = FetchedPage(url, sources.title(url, page.title), page.text, page.published_on)
        self._pages.put(page)
        return page

    def read(self, url: str, domains: Collection[str],
             may: Callable[[str], bool] | None = None) -> FetchedPage | None:
        """one page, downloaded now, with the documents it links. `may(url)` is asked before any
        further address the page leads to"""
        return self._fetch(url, domains, may=may)

    def index_all(self, pages: list[FetchedPage], run: Run) -> None:
        for number, page in enumerate(pages, 1):
            run.say(f"Indexing page {number}/{len(pages)} — {page.title[:60]}")
            self.index_page(page, run.warn)

    def index_page(self, page: FetchedPage, warn: Callable[[str], None]) -> int:
        """cut a page into pieces and store what each one means as numbers (its embedding). gives
        how many pieces were new: a page indexed before gives 0"""
        if len(page.text) > self._max_page_chars:
            warn(f"{page.title or page.url} is larger than the safety limit "
                 f"({self._max_page_chars:,} chars), only the first part was searched.")
        model = self._embedder.model_name
        if self._index.has(page, model, CHUNK_CHARS):
            return 0
        text = page.text[:self._max_page_chars]
        chunks = structure_chunks(text, CHUNK_CHARS, _CHUNK_OVERLAP, warn)
        if chunks:
            self._pages.put(page)  # the pieces belong to a saved page
            embeddings = self._embedder.embed(chunks)
            self._index.put(page, model, CHUNK_CHARS, list(zip(chunks, embeddings, strict=True)))
        return len(chunks)
