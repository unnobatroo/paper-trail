"""the connection to postgres. every class that reads or writes tables builds on Repo"""

from __future__ import annotations

import json
import os
from functools import lru_cache

import psycopg
from sqlalchemy import bindparam, create_engine, text
from sqlalchemy.engine import Connection, Engine


@lru_cache(maxsize=8)
def engine(dsn: str) -> Engine:
    """the shared connections to one database. dsn is a url or libpq conninfo ("host=.. user=..")"""
    # a transaction-mode pooler (supabase's port 6543) can't keep prepared statements across
    # requests, so DB_TRANSACTION_POOLER=1 turns psycopg's automatic preparing off
    prepare = None if os.environ.get("DB_TRANSACTION_POOLER") else 5
    # psycopg connects, because sqlalchemy's own parser only reads urls.
    # a serverless deployment runs many small instances, so it sets the pool low (DB_POOL_SIZE=1)
    return create_engine("postgresql+psycopg://",
                         creator=lambda: psycopg.connect(dsn, prepare_threshold=prepare),
                         # an error never quotes what was being saved into the logs
                         hide_parameters=True,
                         pool_pre_ping=True, pool_size=int(os.environ.get("DB_POOL_SIZE", "5")),
                         max_overflow=int(os.environ.get("DB_MAX_OVERFLOW", "5")))


def as_json(value) -> str:
    return json.dumps(value, ensure_ascii=False)


def allow_writes(conn: Connection) -> None:
    """the public site's login is read-only until a transaction's first statement says otherwise.
    only what a reviewer may do there says so"""
    conn.execute(text("SET TRANSACTION READ WRITE"))


class Repo:
    """short ways to run sql. each call is its own transaction; a method that needs several
    statements to succeed or fail together opens one with self._engine.begin()"""

    def __init__(self, dsn: str):
        self.dsn = dsn
        self._engine = engine(dsn)

    def _one(self, sql: str, **params):
        """the first row, or None"""
        with self._engine.begin() as conn:
            return conn.execute(text(sql), params).mappings().first()

    def _all(self, sql: str, **params):
        """every row. a list can be used as `IN :name`"""
        stmt = text(sql)
        for name, value in params.items():
            if isinstance(value, list):
                stmt = stmt.bindparams(bindparam(name, expanding=True))
        with self._engine.begin() as conn:
            return conn.execute(stmt, params).mappings().all()

    def _exec(self, sql: str, **params) -> int:
        """run a change; how many rows it touched"""
        with self._engine.begin() as conn:
            return conn.execute(text(sql), params).rowcount

    def _lock(self, conn: Connection, key: str) -> None:
        """whoever asks for the same key waits until this transaction ends"""
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"), {"k": key})
