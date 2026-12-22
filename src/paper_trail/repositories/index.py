"""page/vector cache on postgres + dense/lexical rank fusion you can inspect"""

import hashlib
import json
from collections.abc import Collection, Mapping
from typing import NamedTuple

from sqlalchemy import text

from ..domain.ranking import reciprocal_rank_fusion
from ..sources.fetch import FetchedPage
from .database import Repo

# pgvector column width, shorter vectors get zero-padded (cosine doesn't care)
VECTOR_DIM = 1024


def fit_vector(vec: list[float], dim: int = VECTOR_DIM) -> list[float]:
    """pad to the column width, wider vectors can't be stored so blow up loudly"""
    if len(vec) > dim:
        raise ValueError(
            f"embedding has {len(vec)} dims, the pgvector column holds {dim}: "
            "use a model with <= 1024 dims or widen the column")
    return vec + [0.0] * (dim - len(vec))


def content_key(model: str, chunk_size: int, text: str) -> str:
    """key for a doc's chunk vectors: new model, chunk size or text = recompute"""
    return hashlib.sha256(
        f"structure-v2|{model}|{chunk_size}|{text}".encode()).hexdigest()[:24]


class Passage(NamedTuple):
    """a chunk of a page that may answer a commitment"""

    page: FetchedPage
    text: str
    similarity: float  # cosine, from the retrieval
    relevance: float | None = None  # the reranker's, None without one


_CHUNKS = "FROM chunks c JOIN pages p ON p.id=c.page_id"
# a chunk of this model, whatever the version of its page's text: the key is "<model>:" and
# a content_key's 24 hex characters
_OF_MODEL = "left(c.embed_model, :prefix_len) = :prefix AND length(c.embed_model) = :key_len"
# the stemmed terms ORed: the query is a whole commitment, no chunk has every word, so an AND
# query (websearch/plainto) matches nothing and hybrid goes dense-only
_TSQ = "replace(plainto_tsquery(CAST(:cfg AS regconfig), :terms)::text, '&', '|')::tsquery"


def _of_model(model: str) -> dict:
    prefix = model + ":"
    return {"prefix": prefix, "prefix_len": len(prefix), "key_len": len(prefix) + 24}


def _vector(values: list[float]) -> str:
    return json.dumps(fit_vector(values))


class PostgresPageStore(Repo):
    def get(self, url: str) -> FetchedPage | None:
        row = self._one("SELECT url, title, text, published_on FROM pages WHERE url=:url", url=url)
        return FetchedPage(**row) if row else None

    def put(self, page: FetchedPage) -> None:
        self._exec("INSERT INTO pages(url, title, text, published_on)"
                   " VALUES (:url, :title, :text, :published_on) ON CONFLICT(url) DO UPDATE"
                   " SET title=excluded.title, text=excluded.text,"
                   " published_on=excluded.published_on",
                   url=page.url, title=page.title, text=page.text, published_on=page.published_on)


class PostgresVectorIndex(Repo):
    def __init__(self, database_url: str, ts_config: str = "simple"):
        super().__init__(database_url)
        # the stemmer of the lexical side, the profile's postgres text search config
        self.ts_config = ts_config

    def _key(self, page: FetchedPage, model: str, chunk_size: int) -> str:
        # the vectors depend on the model, the chunking and the text, nothing else
        return model + ":" + content_key(model, chunk_size, page.text)

    def has(self, page: FetchedPage, model: str, chunk_size: int) -> bool:
        return self._one(f"SELECT 1 {_CHUNKS} WHERE p.url=:url AND c.embed_model=:key"
                         " AND c.chunk_index=0",
                         url=page.url, key=self._key(page, model, chunk_size)) is not None

    def get(self, page: FetchedPage, model: str, chunk_size: int
            ) -> list[tuple[str, list[float]]] | None:
        rows = self._all(f"SELECT c.text, c.embedding::text AS embedding {_CHUNKS}"
                         " WHERE p.url=:url AND c.embed_model=:key ORDER BY c.chunk_index",
                         url=page.url, key=self._key(page, model, chunk_size))
        return [(r["text"], json.loads(r["embedding"])) for r in rows] or None

    def put(self, page: FetchedPage, model: str, chunk_size: int,
            pairs: list[tuple[str, list[float]]]) -> None:
        key = self._key(page, model, chunk_size)
        with self._engine.begin() as conn:
            pid = conn.execute(text("SELECT id FROM pages WHERE url=:url"),
                               {"url": page.url}).scalar()
            if pid is None:
                raise ValueError("cache the source page before its vectors")
            # every older version too: the corpus search finds a page's chunks by model
            conn.execute(text(f"DELETE FROM chunks c WHERE c.page_id=:pid AND {_OF_MODEL}"),
                         {"pid": pid, **_of_model(model)})
            if pairs:
                conn.execute(text(
                    "INSERT INTO chunks(page_id, embed_model, chunk_index, text, embedding,"
                    " lexical) VALUES (:pid, :key, :i, :text, CAST(:vec AS vector),"
                    " to_tsvector(CAST(:cfg AS regconfig), :text))"),
                    [{"pid": pid, "key": key, "i": i, "text": t, "vec": _vector(v),
                      "cfg": self.ts_config} for i, (t, v) in enumerate(pairs)])

    def match(self, query: list[float], query_text: str, model: str, chunk_size: int,
              pages: list[FetchedPage], k: int) -> list[Passage]:
        """the best passages of these pages, best first"""
        if not pages or not any(query):
            return []
        by_url = {p.url: p for p in pages}
        rows = self._hybrid(
            "WHERE p.url = ANY(:urls) AND c.embed_model = ANY(:models)", query, query_text, k,
            urls=list(by_url), models=[self._key(p, model, chunk_size) for p in pages])
        return [Passage(by_url[r["url"]], r["text"], float(r["similarity"])) for r in rows]

    def match_corpus(self, query: list[float], query_text: str, model: str,
                     domains: Collection[str], k: int) -> list[Passage]:
        """the best passages of the corpus read from these domains' sites (and subdomains',
        as fetching allows), beyond the pages a search fetched itself, best first"""
        if not domains or not any(query):
            return []
        rows = self._hybrid(
            "JOIN corpus_items ci ON ci.page_id = p.id"
            f" WHERE ci.status = 'indexed' AND {_OF_MODEL} AND EXISTS ("
            "   SELECT 1 FROM unnest(CAST(:domains AS text[])) d"
            "   WHERE ci.host = d OR right(ci.host, length(d) + 1) = '.' || d)",
            query, query_text, k,
            # hnsw takes ef_search neighbours before the filters apply: widen it so the
            # corpus's passages are among them (pgvector before 0.8 can't scan on)
            ef_search=400, domains=sorted(domains), **_of_model(model))
        if not rows:
            return []
        pages = {r["url"]: FetchedPage(**r) for r in self._all(
            "SELECT url, title, text, published_on FROM pages WHERE url IN :urls",
            urls=sorted({r["url"] for r in rows}))}
        return [Passage(pages[r["url"]], r["text"], float(r["similarity"])) for r in rows]

    def _hybrid(self, scope: str, query: list[float], query_text: str, k: int,
                ef_search: int | None = None, **params) -> list[Mapping]:
        """the k best chunks in `scope` (the sql after the chunk-page join): nearest by meaning
        and best by words, fused by rank"""
        params |= {"q": _vector(query), "terms": query_text, "cfg": self.ts_config,
                   "pool": max(k * 4, 20)}
        base = ("SELECT c.id, c.text, p.url,"
                f" 1 - (c.embedding <=> CAST(:q AS vector)) AS similarity {_CHUNKS} {scope}")
        with self._engine.begin() as conn:
            if ef_search is not None:
                conn.execute(text(f"SET LOCAL hnsw.ef_search = {ef_search:d}"))
            # order by the bare cosine op or postgres won't use hnsw
            dense = conn.execute(text(
                f"{base} ORDER BY c.embedding <=> CAST(:q AS vector) LIMIT :pool"
            ), params).mappings().all()
            lexical = conn.execute(text(
                f"{base} AND c.lexical @@ {_TSQ}"
                f" ORDER BY ts_rank_cd(c.lexical, {_TSQ}) DESC, c.id LIMIT :pool"
            ), params).mappings().all()
        rows = {r["id"]: r for r in [*dense, *lexical]}
        fused = reciprocal_rank_fusion([[r["id"] for r in dense], [r["id"] for r in lexical]])
        return [rows[i] for i in sorted(fused, key=lambda i: (-fused[i], i))[:k]]
