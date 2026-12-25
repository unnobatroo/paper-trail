"""an official site's documents on their way into the corpus: listed, then read and indexed"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from sqlalchemy import text

from .database import Repo


@dataclass(frozen=True)
class CorpusItem:
    url: str
    host: str
    kind: str = ""
    title: str = ""
    listed_on: date | None = None
    found_on: str = ""
    id: int | None = None
    attempts: int = 0


class CorpusRepository(Repo):
    def add(self, items: list[CorpusItem]) -> int:
        """list urls not listed yet; how many were new"""
        if not items:
            return 0
        with self._engine.begin() as conn:
            return conn.execute(text(
                "INSERT INTO corpus_items(url, host, kind, title, listed_on, found_on)"
                " VALUES (:url, :host, :kind, :title, :listed_on, :found_on)"
                " ON CONFLICT (url) DO NOTHING"),
                [{"url": i.url, "host": i.host, "kind": i.kind, "title": i.title,
                  "listed_on": i.listed_on, "found_on": i.found_on} for i in items]).rowcount

    def next_batch(self, host: str, limit: int, since: date | None = None,
                   kinds: list[str] | None = None, max_attempts: int = 3) -> list[CorpusItem]:
        """what to read next: newest first, taking turns across kinds, so one big collection
        (11,496 council decisions) can't use up a budget the small ones (a hundred project
        pages) need; only the kinds given (all when None); nothing older than `since`;
        failures retried up to max_attempts"""
        only = " AND kind IN :kinds" if kinds is not None else ""
        params = {"kinds": list(kinds) or [""]} if kinds is not None else {}
        rows = self._all(
            "SELECT id, url, host, kind, title, listed_on, found_on, attempts FROM ("
            " SELECT *, row_number() OVER (PARTITION BY kind"
            "   ORDER BY listed_on DESC NULLS LAST, id) AS turn FROM corpus_items"
            " WHERE host = :host AND (status = 'listed' OR (status = 'failed'"
            "   AND attempts < :max_attempts))"
            "   AND (CAST(:since AS date) IS NULL OR listed_on IS NULL OR listed_on >= :since)"
            f"  {only}"
            ") q ORDER BY turn, kind LIMIT :limit",
            host=host, limit=limit, since=since, max_attempts=max_attempts, **params)
        return [CorpusItem(**r) for r in rows]

    def retitle_page(self, page_url: str, title: str) -> None:
        """a stored page's title, its text and chunks untouched"""
        self._exec("UPDATE pages SET title = :title WHERE url = :url AND title <> :title",
                   url=page_url, title=title)

    def indexed(self, item_id: int, page_url: str, title: str) -> None:
        self._exec("UPDATE corpus_items SET status = 'indexed', error = '', updated_at = now(),"
                   " attempts = attempts + 1, title = :title,"
                   " page_id = (SELECT id FROM pages WHERE url = :url) WHERE id = :id",
                   id=item_id, url=page_url, title=title)

    def failed(self, item_id: int, error: str) -> None:
        self._exec("UPDATE corpus_items SET status = 'failed', attempts = attempts + 1,"
                   " error = :error, updated_at = now() WHERE id = :id",
                   id=item_id, error=error[:500])

    def skipped(self, item_id: int, reason: str) -> None:
        self._exec("UPDATE corpus_items SET status = 'skipped', error = :reason,"
                   " updated_at = now() WHERE id = :id", id=item_id, reason=reason[:500])

    def summary(self, host: str | None = None) -> dict[str, dict[str, int]]:
        """per host, how many items are in each status"""
        rows = self._all("SELECT host, status, count(*) AS n FROM corpus_items"
                         " WHERE CAST(:host AS text) IS NULL OR host = :host"
                         " GROUP BY host, status ORDER BY host, status", host=host)
        out: dict[str, dict[str, int]] = {}
        for r in rows:
            out.setdefault(r["host"], {})[r["status"]] = r["n"]
        return out
