"""the worker's start: only with a login that can't review, then jobs until it's told to stop"""

import os
import signal
import subprocess
import sys
import time
import uuid
from urllib.parse import urlsplit, urlunsplit

import psycopg
import pytest

from paper_trail import worker
from paper_trail.api.deps import get_state
from paper_trail.jobs.postgres import PostgresJobRunner
from tests.sources.pdfs import make_pdf

NO_REVIEW = "worker credentials must have no review capabilities"


@pytest.fixture
def worker_env(monkeypatch, tmp_path):
    """a worker's settings on a given database, with no model or search to call"""
    # empty strings beat whatever a local .env says
    for name in ("HF_TOKEN", "LLM_BASE_URL", "LLM_MODEL", "EMBED_BASE_URL", "TYPESAFE_API_KEY",
                 "RERANK_BASE_URL"):
        monkeypatch.setenv(name, "")
    for name, value in {"APP_ENV": "test", "PROCESS_ROLE": "worker", "EMBED_MODEL": "hashing",
                        "RERANKER": "none", "NER": "none", "PARSER": "pypdf",
                        "SEARCH_PROVIDER": "fixture", "DOCUMENT_DIR": str(tmp_path)}.items():
        monkeypatch.setenv(name, value)
    get_state.cache_clear()
    yield lambda dsn: monkeypatch.setenv("DATABASE_URL", dsn)
    get_state.cache_clear()


@pytest.fixture
def refused(worker_env, monkeypatch):
    """main() on this database has to raise before it makes a worker"""
    def started(*_args):
        raise AssertionError("the worker started")

    def check(dsn, reason):
        worker_env(dsn)
        monkeypatch.setattr(worker, "PostgresWorker", started)
        with pytest.raises(RuntimeError, match=reason):
            worker.main()

    return check


@pytest.fixture
def stranger_dsn(dsn):
    """a login of another name that may do nothing at all, gone again after the test"""
    name = f"stranger_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute(f"CREATE ROLE {name} LOGIN PASSWORD 'test-only'")
        conn.execute(f"GRANT SELECT ON language_profiles, documents TO {name}")
    u = urlsplit(dsn)
    yield urlunsplit(u._replace(netloc=f"{name}:test-only@{u.hostname}:{u.port}"))
    with psycopg.connect(dsn, autocommit=True) as conn:
        conn.execute(f"DROP OWNED BY {name}")
        conn.execute(f"DROP ROLE {name}")


def test_the_owner_login_is_refused(dsn, refused):
    refused(dsn, NO_REVIEW)


def test_another_login_is_refused_even_when_it_cannot_review(stranger_dsn, refused):
    refused(stranger_dsn, NO_REVIEW)


@pytest.mark.parametrize("grant", [
    "UPDATE (review_status) ON candidates",
    "UPDATE (review_status) ON links",
    "INSERT ON commitments",
])
def test_the_worker_login_is_refused_once_it_can_review(dsn, worker_dsn, refused, grant):
    # the grant is in this test's own database, so it goes away with it
    with psycopg.connect(dsn) as conn:
        conn.execute(f"GRANT {grant} TO paper_trail_worker")
    refused(worker_dsn, NO_REVIEW)


def test_a_process_that_is_not_the_worker_is_refused(worker_dsn, refused, monkeypatch):
    monkeypatch.setenv("PROCESS_ROLE", "api")
    refused(worker_dsn, "worker requires PROCESS_ROLE=worker")


def test_it_runs_a_queued_job_and_stops_on_sigterm(dsn, worker_dsn, worker_env, tmp_path):
    (tmp_path / "strategy.pdf").write_bytes(make_pdf(["Plant 200 trees by 2030."]))
    queue = PostgresJobRunner(dsn)
    job = queue.submit("ingest", {"name": "strategy.pdf", "title": "Strategy",
                                  "publisher": "Municipality"})
    worker_env(worker_dsn)
    # a process of its own, started as in production: signals only reach a main thread
    log_file = tmp_path / "worker.log"
    with log_file.open("w") as log:
        process = subprocess.Popen([sys.executable, "-m", "paper_trail.worker"],
                                   env=os.environ.copy(), stdout=log, stderr=log)
        try:
            deadline = time.monotonic() + 60
            while (process.poll() is None and time.monotonic() < deadline
                   and queue.get(job.id).status in ("queued", "running")):
                time.sleep(0.1)
            done = queue.get(job.id)
            assert done.status == "done", f"{done}\n{log_file.read_text()}"
            # no model is configured, so the document is recorded and nothing is found in it
            assert done.result["document_id"] and done.result["candidates"] == 0
            assert process.poll() is None  # still waiting for more
            process.send_signal(signal.SIGTERM)
            assert process.wait(timeout=20) == 0
        finally:
            process.kill()
            process.wait()
