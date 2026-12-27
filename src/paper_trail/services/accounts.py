"""logging in. accounts are made by whoever runs the site, with `maintenance account`"""

from __future__ import annotations

import hashlib
import secrets

from pwdlib import PasswordHash

from ..repositories.accounts import AccountRepository

_hasher = PasswordHash.recommended()
# checked when there is no account to check, so that both take as long
_NOBODY = _hasher.hash(secrets.token_urlsafe())


def _hashed(token: str) -> str:
    """a token is long and random, so a fast hash is enough"""
    return hashlib.sha256(token.encode()).hexdigest()


def _plain(name: str) -> str:
    return name.strip().lower()


class AccountService:
    def __init__(self, accounts: AccountRepository):
        self._accounts = accounts

    def add(self, name: str) -> str | None:
        """the new account's password, shown only now. None = the name is taken"""
        password = secrets.token_urlsafe(15)
        return password if self._accounts.add(_plain(name), _hasher.hash(password)) else None

    def new_password(self, name: str) -> str | None:
        """None = no such account"""
        password = secrets.token_urlsafe(15)
        done = self._accounts.set_password(_plain(name), _hasher.hash(password))
        return password if done else None

    def remove(self, name: str) -> bool:
        return self._accounts.remove(_plain(name))

    def names(self) -> list[str]:
        return self._accounts.names()

    def log_in(self, name: str, password: str) -> str | None:
        """what the browser keeps to stay logged in. None when the two don't match, or after too
        many tries"""
        kept = self._accounts.take_try(_plain(name))
        if not _hasher.verify(password, kept or _NOBODY) or kept is None:
            return None
        token = secrets.token_urlsafe(32)
        return token if self._accounts.log_in(_plain(name), kept, _hashed(token)) else None

    def is_logged_in(self, token: str) -> bool:
        return self._accounts.is_logged_in(_hashed(token))

    def log_out(self, token: str) -> None:
        self._accounts.log_out(_hashed(token))
