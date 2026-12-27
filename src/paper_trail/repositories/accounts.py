"""who may change things, and which browsers are logged in"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import text

from .database import Repo, allow_writes

# wrong passwords in a row, then the account waits
MAX_TRIES = 10
WAIT = timedelta(minutes=15)
LOGIN_LASTS = timedelta(days=30)


class AccountRepository(Repo):
    def add(self, name: str, password_hash: str) -> bool:
        """False = the name is taken"""
        return self._exec("""INSERT INTO accounts(name, password_hash) VALUES (:name, :hash)
                             ON CONFLICT DO NOTHING""", name=name, hash=password_hash) > 0

    def set_password(self, name: str, password_hash: str) -> bool:
        """logs the account out everywhere. False = no such account"""
        with self._engine.begin() as conn:
            account = conn.execute(text("""
                UPDATE accounts SET password_hash = :hash, tries = 0 WHERE name = :name
                RETURNING id"""), {"name": name, "hash": password_hash}).scalar()
            conn.execute(text("DELETE FROM logins WHERE account_id = :id"), {"id": account})
        return account is not None

    def remove(self, name: str) -> bool:
        return self._exec("DELETE FROM accounts WHERE name = :name", name=name) > 0

    def names(self) -> list[str]:
        return [row["name"] for row in self._all("SELECT name FROM accounts ORDER BY name")]

    def take_try(self, name: str) -> str | None:
        """count a try before its password is looked at, so that many at once all count.
        the password's hash, or None when there is no such account or it has to wait"""
        with self._engine.begin() as conn:
            allow_writes(conn)
            return conn.execute(text("""
                UPDATE accounts
                SET tries = CASE WHEN last_try_at > now() - :wait THEN tries + 1 ELSE 1 END,
                    last_try_at = now()
                WHERE name = :name
                  AND (tries < :most OR last_try_at IS NULL OR last_try_at <= now() - :wait)
                RETURNING password_hash"""),
                {"name": name, "most": MAX_TRIES, "wait": WAIT}).scalar()

    def log_in(self, name: str, password_hash: str, token_hash: str) -> bool:
        """keep a login. False = the password was changed, or the account removed, just now"""
        with self._engine.begin() as conn:
            allow_writes(conn)
            conn.execute(text("DELETE FROM logins WHERE expires_at < now()"))
            account = conn.execute(text("""
                UPDATE accounts SET tries = 0 WHERE name = :name AND password_hash = :hash
                RETURNING id"""), {"name": name, "hash": password_hash}).scalar()
            if account is None:
                return False
            conn.execute(text("""
                INSERT INTO logins(token_hash, account_id, expires_at)
                VALUES (:token, :account, now() + :lasts)"""),
                {"token": token_hash, "account": account, "lasts": LOGIN_LASTS})
        return True

    def is_logged_in(self, token_hash: str) -> bool:
        return self._one("SELECT 1 FROM logins WHERE token_hash = :token AND expires_at > now()",
                         token=token_hash) is not None

    def log_out(self, token_hash: str) -> None:
        with self._engine.begin() as conn:
            allow_writes(conn)
            conn.execute(text("DELETE FROM logins WHERE token_hash = :token"),
                         {"token": token_hash})
