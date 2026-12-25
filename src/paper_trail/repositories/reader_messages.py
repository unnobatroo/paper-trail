"""what readers sent about a promise, until a reviewer has dealt with it"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import text
from sqlalchemy.engine import Connection

from ..domain.models import ReaderMessage
from .database import Repo

# waiting messages, so that nobody can fill the database
MAX_WAITING = 500
MAX_WAITING_PER_PROMISE = 20


class ChallengeUsed(Exception):
    """this solved challenge has let a message through before"""


class InboxFull(Exception):
    """too many messages are waiting to be read"""


def _allow_writes(conn: Connection) -> None:
    """the public site's login is read-only until a transaction's first statement says otherwise"""
    conn.execute(text("SET TRANSACTION READ WRITE"))


class ReaderMessageRepository(Repo):
    def is_used(self, challenge: str) -> bool:
        """a quick look without waiting for anyone. add() is what makes sure"""
        return self._one("SELECT 1 FROM used_challenges WHERE signature = :s",
                         s=challenge) is not None

    def add(self, message: ReaderMessage, commitments: list[int], challenge: str,
            expires_at: datetime) -> None:
        """keep the message with the first of its promise's commitments and mark its challenge
        as used, or neither"""
        with self._engine.begin() as conn:
            _allow_writes(conn)
            # one at a time, so that the counts below hold
            self._lock(conn, "reader_messages")
            # an hour late, in case this clock runs ahead of the one that checks them
            conn.execute(text(
                "DELETE FROM used_challenges WHERE expires_at < now() - interval '1 hour'"))
            if not conn.execute(text("""
                INSERT INTO used_challenges(signature, expires_at) VALUES (:s, :e)
                ON CONFLICT DO NOTHING"""), {"s": challenge, "e": expires_at}).rowcount:
                raise ChallengeUsed
            waiting = conn.execute(text("""
                SELECT count(*) AS everywhere,
                       count(*) FILTER (WHERE commitment_id = ANY(:ids)) AS here
                FROM reader_messages"""), {"ids": commitments}).one()
            if waiting.everywhere >= MAX_WAITING or waiting.here >= MAX_WAITING_PER_PROMISE:
                raise InboxFull
            conn.execute(text("""
                INSERT INTO reader_messages(commitment_id, kind, url, note)
                VALUES (:commitment_id, :kind, :url, :note)"""),
                         {"commitment_id": commitments[0],
                          **message.model_dump(include={"kind", "url", "note"})})

    def all(self) -> list[ReaderMessage]:
        """the newest first"""
        rows = self._all("SELECT * FROM reader_messages ORDER BY created_at DESC, id DESC")
        return [ReaderMessage(**row) for row in rows]

    def delete(self, message_id: int) -> bool:
        with self._engine.begin() as conn:
            _allow_writes(conn)
            return conn.execute(text("DELETE FROM reader_messages WHERE id = :id"),
                                {"id": message_id}).rowcount > 0
