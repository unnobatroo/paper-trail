"""erase machine output, queue the pipeline again, manage deployment data

  python -m paper_trail.maintenance --help        every command, with its options

reset/rerun/source need the owner dsn in DATABASE_URL (api/worker roles
can't delete)
"""

import json
import os
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated

import psycopg
import typer

from .domain.models import OfficialSource
from .jobs.postgres import PostgresJobRunner
from .repositories.db import connect
from .repositories.evidence import EvidenceRepository
from .repositories.policy import PolicyRepository
from .services.workspace_service import display_title

app = typer.Typer(no_args_is_help=True, add_completion=False, help=__doc__)
source_app = typer.Typer(help="the official_sources registry: domains + asset-owner routing")
corpus_app = typer.Typer(help="an official site's documents, read once for the evidence search")
profile_app = typer.Typer(help="language profiles, the rules' word lists")
notes_app = typer.Typer(help="plain-english notes and ai suggestions on queue items")
app.add_typer(source_app, name="source")
app.add_typer(corpus_app, name="corpus")
app.add_typer(profile_app, name="profile")
app.add_typer(notes_app, name="notes")


def _owner_dsn() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise typer.BadParameter("DATABASE_URL is not set")
    return url


@contextmanager
def _transaction(url: str, *, yes: bool) -> Iterator[psycopg.Connection]:
    """all or nothing: committed with `yes`, else rolled back, which makes it a dry run"""
    with connect(url) as conn:
        yield conn
        # committed in here, so a commit that fails still closes the connection
        if yes:
            conn.commit()
        else:
            conn.rollback()


def _local_repo():
    from .settings import load
    settings = load()
    return settings, PolicyRepository(settings.database_url)


def _gone(evidence_id: str) -> str:
    # evidence nothing points at after links/budgets are cleared = generated, goes
    return (f"NOT EXISTS (SELECT 1 FROM links l WHERE l.evidence_id = {evidence_id})"
            f" AND NOT EXISTS (SELECT 1 FROM budgets b WHERE b.evidence_id = {evidence_id})")


# anything a person decided (or that hangs off it) isn't "generated"
# not exists, not "not in": one null in the subquery and not in matches nothing
# budgets without evidence come from the doc itself, they stay
GENERATED = [
    ("budgets", "DELETE FROM budgets b WHERE b.evidence_id IS NOT NULL AND NOT EXISTS"
                " (SELECT 1 FROM links l WHERE l.evidence_id = b.evidence_id"
                " AND l.review_status <> 'unreviewed')"),
    ("links", "DELETE FROM links WHERE review_status = 'unreviewed'"),
    # artifacts hang off evidence, unhook them from the passages about to go
    ("artifact_evidence", "DELETE FROM artifact_evidence ae WHERE " + _gone("ae.evidence_id")),
    ("implementation_artifacts", "UPDATE implementation_artifacts SET status = 'active',"
                                 " status_evidence_id = NULL, updated_at = now()"
                                 " WHERE status_evidence_id IS NOT NULL AND "
                                 + _gone("status_evidence_id")),
    # ...then re-escalate from what's left, same rule as link_artifact
    ("implementation_artifacts", "UPDATE implementation_artifacts a SET status = s.status,"
                                 " status_evidence_id = s.evidence_id FROM"
                                 " (SELECT DISTINCT ON (ae.artifact_id) ae.artifact_id, e.id"
                                 " evidence_id, CASE e.polarity WHEN 'termination' THEN"
                                 " 'terminated' ELSE 'amended' END status FROM artifact_evidence"
                                 " ae JOIN evidence e ON e.id = ae.evidence_id WHERE e.polarity"
                                 " IN ('amendment', 'termination') ORDER BY ae.artifact_id,"
                                 " e.polarity = 'termination' DESC, e.id) s"
                                 " WHERE a.id = s.artifact_id AND a.status_evidence_id IS NULL"),
    ("implementation_artifacts", "DELETE FROM implementation_artifacts a WHERE NOT EXISTS"
                                 " (SELECT 1 FROM artifact_evidence ae"
                                 " WHERE ae.artifact_id = a.id)"),
    ("evidence", "DELETE FROM evidence e WHERE " + _gone("e.id")),
    ("candidates", "DELETE FROM candidates c WHERE c.review_status = 'unreviewed'"
                   " AND NOT EXISTS (SELECT 1 FROM commitments m WHERE m.candidate_id = c.id)"),
    # the candidates went, so the next ingest has to read those pages again
    ("document_ingest_pages", "DELETE FROM document_ingest_pages"),
    ("document_ingest_misses", "DELETE FROM document_ingest_misses"),
    ("jobs", "DELETE FROM jobs WHERE status NOT IN ('queued', 'running')"),
    # notes have no fk (two subject tables), drop the ones whose item just went
    ("notes", "DELETE FROM notes n WHERE (n.subject_kind = 'candidate' AND NOT EXISTS"
              " (SELECT 1 FROM candidates c WHERE c.id = n.subject_id)) OR"
              " (n.subject_kind = 'link' AND NOT EXISTS"
              " (SELECT 1 FROM links l WHERE l.id = n.subject_id))"),
]
CACHE = [("chunks", "DELETE FROM chunks"),
         # the corpus's read pages go with the cache, so its items wait to be read again
         ("corpus_items", "UPDATE corpus_items SET status = 'listed', page_id = NULL,"
                          " attempts = 0, error = '', updated_at = now()"
                          " WHERE page_id IS NOT NULL"),
         ("pages", "DELETE FROM pages")]
# children first, fks don't cascade
EVERYTHING = ["notes", "budgets", "links", "artifact_evidence", "implementation_artifacts",
              "evidence", "commitments", "candidates", "document_ingest_pages",
              "document_ingest_misses", "documents", "chunks", "corpus_items", "pages",
              "official_sources", "jobs"]


def reset(url: str, *, cache: bool, everything: bool, yes: bool) -> dict[str, int]:
    steps = ([(t, f"DELETE FROM {t}") for t in EVERYTHING] if everything
             else GENERATED + (CACHE if cache else []))
    counts = {}
    with _transaction(url, yes=yes) as conn:
        for table, sql in steps:
            counts[table] = counts.get(table, 0) + conn.execute(sql).rowcount
    return counts


def merge_duplicates(url: str, *, yes: bool) -> dict[str, int]:
    """one commitment per row: confirming every mention of a passage repeated across a strategy
    made one commitment per mention, each searched on its own. per title and kind, keep the copy
    with the most review decisions; move the others' matches onto it, and where both have the
    same source keep one match, with a reviewer's decision if either had one"""
    counts = {"commitments merged": 0, "matches moved": 0, "repeated matches dropped": 0,
              "decisions carried over": 0, "conflicting decisions (kept the more cautious)": 0}
    with _transaction(url, yes=yes) as conn:
        rows = conn.execute(
            "SELECT c.id, c.title, c.kind, (SELECT count(*) FROM links l"
            " WHERE l.commitment_id = c.id AND l.review_status <> 'unreviewed') AS decided"
            " FROM commitments c ORDER BY c.id").fetchall()
        groups: dict[tuple, list[dict]] = {}
        for r in rows:
            groups.setdefault((" ".join(display_title(r["title"]).lower().split()), r["kind"]),
                              []).append(r)
        for group in groups.values():
            if len(group) < 2:
                continue
            keeper = min(group, key=lambda r: (-r["decided"], r["id"]))["id"]
            for copy in (r["id"] for r in group if r["id"] != keeper):
                _merge_into(conn, keeper, copy, counts)
                counts["commitments merged"] += 1
    return counts


# how little a decision claims: a rejection claims nothing, then the weakest relationship
_CLAIM = ["direct_implementation", "budget", "supporting", "related_but_indirect",
          "probably_unrelated"]


def _caution(decision: dict) -> int:
    if decision["review_status"] == "rejected":
        return len(_CLAIM)
    return _CLAIM.index(decision["relationship"]) if decision["relationship"] in _CLAIM else 0


def _merge_into(conn, keeper: int, copy: int, counts: dict[str, int]) -> None:
    """a copy's matches onto the kept commitment, then the copy goes"""
    for ev in conn.execute(
            "SELECT e.id, e.url, l.id AS link, l.review_status, l.relationship, l.decided_at"
            " FROM evidence e"
            " LEFT JOIN links l ON l.evidence_id = e.id AND l.commitment_id = e.commitment_id"
            " WHERE e.commitment_id = %s", (copy,)).fetchall():
        kept = conn.execute(
            "SELECT e.id, l.id AS link, l.review_status, l.relationship, l.decided_at"
            " FROM evidence e"
            " LEFT JOIN links l ON l.evidence_id = e.id AND l.commitment_id = e.commitment_id"
            " WHERE e.commitment_id = %s AND e.url = %s", (keeper, ev["url"])).fetchone()
        if kept is None:
            conn.execute("UPDATE evidence SET commitment_id = %s WHERE id = %s", (keeper, ev["id"]))
            conn.execute("UPDATE links SET commitment_id = %s WHERE evidence_id = %s",
                         (keeper, ev["id"]))
            counts["matches moved"] += 1
            continue
        decided = ev["review_status"] not in (None, "unreviewed")
        if decided and kept["link"] is not None:
            carry = kept["review_status"] == "unreviewed"
            if carry:
                counts["decisions carried over"] += 1
            elif (kept["review_status"], kept["relationship"]) != (ev["review_status"],
                                                                    ev["relationship"]):
                # the same source judged twice, differently: the claim that asserts less stands
                carry = _caution(ev) > _caution(kept)
                counts["conflicting decisions (kept the more cautious)"] += 1
            if carry:
                conn.execute("UPDATE links SET review_status = %s, relationship = %s,"
                             " decided_at = %s WHERE id = %s",
                             (ev["review_status"], ev["relationship"], ev["decided_at"],
                              kept["link"]))
        # what hangs off the repeated source moves to the kept one or goes with it
        conn.execute("UPDATE implementation_artifacts SET status_evidence_id = %s"
                     " WHERE status_evidence_id = %s", (kept["id"], ev["id"]))
        conn.execute("UPDATE artifact_evidence ae SET evidence_id = %s WHERE evidence_id = %s"
                     " AND NOT EXISTS (SELECT 1 FROM artifact_evidence k WHERE"
                     " k.artifact_id = ae.artifact_id AND k.evidence_id = %s)",
                     (kept["id"], ev["id"], kept["id"]))
        conn.execute("DELETE FROM artifact_evidence WHERE evidence_id = %s", (ev["id"],))
        conn.execute("DELETE FROM budgets WHERE evidence_id = %s", (ev["id"],))
        if ev["link"] is not None:
            conn.execute("DELETE FROM notes WHERE subject_kind = 'link' AND subject_id = %s",
                         (ev["link"],))
        conn.execute("DELETE FROM links WHERE evidence_id = %s", (ev["id"],))
        conn.execute("DELETE FROM evidence WHERE id = %s", (ev["id"],))
        counts["repeated matches dropped"] += 1
    # searched once is searched: the kept commitment takes the latest search of any copy
    conn.execute("UPDATE commitments SET searched_at = greatest(searched_at,"
                 " (SELECT searched_at FROM commitments WHERE id = %s)) WHERE id = %s",
                 (copy, keeper))
    conn.execute("UPDATE commitments SET parent_id = %s WHERE parent_id = %s", (keeper, copy))
    conn.execute("DELETE FROM commitments WHERE id = %s", (copy,))


@app.command("merge-duplicates")
def merge_duplicates_cmd(
        yes: Annotated[bool, typer.Option(help="actually merge")] = False) -> None:
    """one commitment per title and kind, keeping every review decision. a dry run without --yes"""
    for what, n in merge_duplicates(_owner_dsn(), yes=yes).items():
        print(f"{what:44} {n}")
    print("merged" if yes else "dry run, nothing changed: add --yes")


@app.command("reset")
def reset_cmd(
        cache: Annotated[bool, typer.Option(help="also drop fetched pages and chunks")] = False,
        everything: Annotated[bool, typer.Option(help="empty every table, decisions too")] = False,
        yes: Annotated[bool, typer.Option(help="actually delete")] = False) -> None:
    """erase generated rows, keep human decisions. a dry run without --yes"""
    for table, n in reset(_owner_dsn(), cache=cache, everything=everything, yes=yes).items():
        print(f"{table:24} {n}")
    print("deleted" if yes else "dry run, nothing deleted: add --yes")


@app.command()
def rerun(ingest: Annotated[list[str], typer.Option(help="document to extract again")] = [],  # noqa: B006
          title: str = "", publisher: str = "", url: str = "") -> None:
    """queue the pipeline for the worker: ingest documents again, then every evidence search.
    pages the same model already extracted are skipped, `reset` first to read them again"""
    if ingest and not (title and publisher):
        raise typer.BadParameter("--ingest needs --title and --publisher")
    dsn = _owner_dsn()
    jobs = PostgresJobRunner(dsn)
    queued = [jobs.submit("ingest", {"name": n, "title": title, "publisher": publisher,
                                     "url": url}) for n in ingest]
    with connect(dsn) as conn:
        ids = [r["id"] for r in conn.execute("SELECT id FROM commitments ORDER BY id")]
    queued += [jobs.submit("find_evidence", {"commitment_id": i}) for i in ids]
    # submit reuses a waiting job with the same payload, reruns don't pile up
    print(f"{len(queued)} jobs queued or already waiting, the worker picks them up")


@corpus_app.command("list")
def corpus_list(host: str) -> None:
    """queue listing every url a site's sitemaps name (cheap: a few hundred requests)"""
    job = PostgresJobRunner(_owner_dsn()).submit("list_corpus", {"host": host.lower()})
    print(f"queued {job.id}, the worker lists {host}")


@corpus_app.command("build")
def corpus_build(host: str, batches: Annotated[int, typer.Option(help="batches to queue")] = 1,
                 size: Annotated[int, typer.Option(help="documents per batch")] = 50) -> None:
    """queue reading the next listed documents of a site, in small batches so evidence searches
    get their turn between them"""
    jobs = PostgresJobRunner(_owner_dsn())
    for n in range(batches):
        jobs.submit("build_corpus", {"host": host.lower(), "limit": size, "batch": n})
    print(f"queued {batches} batch(es) of {size} for {host}")


@corpus_app.command("status")
def corpus_status(host: str = "") -> None:
    """how many of each site's documents are listed, indexed, failed or skipped"""
    from .repositories.corpus import CorpusRepository
    for site, counts in CorpusRepository(_owner_dsn()).summary(host.lower() or None).items():
        print(site, " ".join(f"{k}={v:,}" for k, v in counts.items()))


@source_app.command("add")
def source_add(source_url: str, publisher: Annotated[str, typer.Option()], title: str = "",
               jurisdiction: Annotated[str | None, typer.Option(
                   help="asset owner (a code from the language profile's jurisdictions) whose "
                        "commitments search this source; omit for the municipality's own")]
               = None) -> None:
    """add or update a source"""
    if jurisdiction is not None:
        known = _jurisdiction_codes()
        if jurisdiction not in known:
            raise typer.BadParameter(f"{jurisdiction!r} isn't a jurisdiction in the stored "
                                     f"language profiles: {', '.join(sorted(known)) or 'none'}")
    EvidenceRepository(_owner_dsn()).upsert_official_source(OfficialSource(
        url=source_url, publisher=publisher, title=title, jurisdiction=jurisdiction))
    source_list()


def _jurisdiction_codes() -> set[str]:
    """every jurisdiction code the stored language profiles name"""
    from .ml.lang import LanguageProfile
    with connect(_owner_dsn()) as conn:
        rows = conn.execute("SELECT profile FROM language_profiles").fetchall()
    return {code for r in rows
            for code in LanguageProfile.from_dict(json.loads(r["profile"])).jurisdiction_codes}


@source_app.command("list")
def source_list() -> None:
    """print the registry with each source's asset owner"""
    for src in EvidenceRepository(_owner_dsn()).official_sources():
        print(f"{(src.jurisdiction or 'all commitments'):26} {src.publisher:30} {src.url}")


@profile_app.command("import")
def profile_import(file: Path) -> None:
    """load a profile json into the db"""
    from .ml.lang import LanguageProfile
    # round-trip through the dataclass so a typo'd field or enum fails here, not at boot
    data = LanguageProfile.load(file).to_dict()
    _local_repo()[1].put_language_profile(data["code"], data)
    print(f"imported {data['code']}")


@profile_app.command("export")
def profile_export(code: str) -> None:
    """print a profile as json"""
    data = _local_repo()[1].language_profile(code)
    if data is None:
        print(f"no profile {code}", file=sys.stderr)
        raise typer.Exit(1)
    print(json.dumps(data, ensure_ascii=False, indent=1))


@notes_app.command("import")
def notes_import(file: Path) -> None:
    """load a jsonl of notes, one Note per line"""
    from .domain.models import Note
    # validate everything first, a bad line halfway shouldn't leave half an import
    rows = [Note.model_validate_json(line)
            for line in file.read_text().splitlines() if line.strip()]
    repo = _local_repo()[1]
    for note in rows:
        repo.put_note(note)
    print(f"import: {len(rows)} notes written")


@notes_app.command("generate")
def notes_generate(links: Annotated[bool, typer.Option(help="evidence links too")] = False,
                   redo: Annotated[bool, typer.Option(help="rewrite existing notes")] = False,
                   limit: int = 0) -> None:
    """our llm writes notes for unreviewed items (goethe in the extraction phase)"""
    settings, repo = _local_repo()
    rows = _generate_notes(settings, repo,
                           EvidenceRepository(settings.database_url),
                           links, redo, limit)
    for note in rows:
        repo.put_note(note)
    print(f"generate: {len(rows)} notes written")


def _generate_notes(settings, repo, evidence, links: bool, redo: bool, limit: int) -> list:
    """our own llm writes them, needs goethe in the extraction phase"""
    from .bootstrap import load_profile
    from .domain.enums import ReviewStatus
    from .ml.client import model_client
    from .ml.notes import NoteWriter, candidate_item, link_item
    if not settings.llm_configured:
        raise SystemExit("LLM_BASE_URL / _MODEL not set, nothing to write notes with")
    profile = load_profile(repo, settings.language)
    items = []
    cands = repo.candidates(ReviewStatus.UNREVIEWED)
    have = set() if redo else set(repo.notes("candidate", [c.id for c in cands]))
    items += [("candidate", c.id, candidate_item(c)) for c in cands if c.id not in have]
    if links:
        links = evidence.links(ReviewStatus.UNREVIEWED)
        have = set() if redo else set(repo.notes("link", [l.id for l in links]))
        todo = [l for l in links if l.id not in have]
        ev = evidence.evidence_many([l.evidence_id for l in todo])
        coms = {c.id: c for c in repo.commitments()}
        items += [("link", l.id, link_item(coms[l.commitment_id], ev[l.evidence_id]))
                  for l in todo if l.evidence_id in ev and l.commitment_id in coms]
    items = items[:limit] if limit else items
    print(f"writing {len(items)} notes with {settings.llm_model}", file=sys.stderr)
    writer = NoteWriter(model_client(settings.llm_base_url, settings.llm_api_key),
                        settings.llm_model, profile, settings.llm_concurrency)
    return writer.write(items)


def main(argv: list[str] | None = None) -> int:
    """entry point, also callable from tests with an argv list"""
    try:
        app(argv, standalone_mode=False)
    except typer.Exit as exc:
        return exc.exit_code
    return 0


if __name__ == "__main__":
    sys.exit(main())
