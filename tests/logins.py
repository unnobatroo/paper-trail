"""the test database's address, for the restricted logins"""

from urllib.parse import urlsplit, urlunsplit


def as_login(dsn: str, name: str) -> str:
    """the same database as another login. all of them have the same password in the tests"""
    url = urlsplit(dsn)
    server = url.netloc.rpartition("@")[2]  # with its port, if it has one
    return urlunsplit(url._replace(netloc=f"{name}:test-only@{server}"))
