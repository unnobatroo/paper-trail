"""raw psycopg for one-off connections: maintenance, the worker's role check, ops scripts
the repositories share a pool of connections instead (database.py)
"""

import psycopg
from psycopg.rows import dict_row


def connect(database_url: str) -> psycopg.Connection[dict]:
    return psycopg.Connection[dict].connect(database_url, row_factory=dict_row, connect_timeout=10)
