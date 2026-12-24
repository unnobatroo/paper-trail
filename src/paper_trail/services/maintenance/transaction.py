"""one all-or-nothing change to the database, with a dry run"""

from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager

import psycopg

from ...repositories.db import connect


@contextmanager
def transaction(url: str, *, yes: bool) -> Generator[psycopg.Connection[dict]]:
    """committed with `yes`, else rolled back, which makes it a dry run"""
    with connect(url) as conn:
        yield conn
        # committed in here, so a commit that fails still closes the connection
        if yes:
            conn.commit()
        else:
            conn.rollback()
