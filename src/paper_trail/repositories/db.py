"""raw psycopg for one-off connections: maintenance, the worker's role check, ops scripts
the stores go through store.Repo's pooled engine
"""

import psycopg
from psycopg.rows import dict_row


def connect(database_url: str) -> psycopg.Connection[dict]:
    return psycopg.connect(database_url, row_factory=dict_row, connect_timeout=10)
