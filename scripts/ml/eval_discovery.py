"""old vs new evidence discovery, judged by a reviewer

  export DATABASE_URL=<owner dsn>
  uv run python scripts/ml/eval_discovery.py run data/eval/discovery.jsonl -n 50
  (review those commitments' matches in To review)
  uv run python scripts/ml/eval_discovery.py score data/eval/discovery.jsonl

run: for commitments the old search already covered, notes the sources it linked, then
searches again with this checkout's discovery and notes what that one linked and how long
it took. the new matches land in To review next to the old ones, so one review judges both.
score: a source counts as relevant when its match was confirmed with any relationship but
"probably unrelated". per method: recall (its share of every relevant source found by
either), precision (relevant among its judged matches), and how much of it is still unjudged
"""
import argparse
import json
import os
import random
import statistics
import time
from pathlib import Path

from sqlalchemy import text

from paper_trail.bootstrap import build_state
from paper_trail.repositories.store import engine

LINKED = text(
    "SELECT e.url, l.review_status, l.relationship FROM links l"
    " JOIN evidence e ON e.id = l.evidence_id WHERE l.commitment_id = :cid")
# how long the old search took for a commitment: its last finished job
OLD_SECONDS = text(
    "SELECT extract(epoch FROM updated_at - locked_at) FROM jobs WHERE kind = 'find_evidence'"
    " AND status = 'done' AND (payload->>'commitment_id')::int = :cid"
    " ORDER BY updated_at DESC LIMIT 1")


def _linked(conn, cid: int) -> list[dict]:
    return [dict(r) for r in conn.execute(LINKED, {"cid": cid}).mappings()]


def run(out: Path, n: int, seed: int) -> None:
    state = build_state()
    dsn = os.environ["DATABASE_URL"]
    with engine(dsn).connect() as conn:
        # searched by the old discovery, whatever it found: nothing relevant is an outcome too
        searched = [r[0] for r in conn.execute(text(
            "SELECT id FROM commitments WHERE searched_at IS NOT NULL ORDER BY 1"))]
    done = {json.loads(line)["commitment_id"] for line in out.read_text().splitlines()
            if line.strip()} if out.exists() else set()
    # one fixed order per seed: a smaller run is the start of a larger one, so it resumes
    random.Random(seed).shuffle(searched)
    sample = [c for c in searched[:n] if c not in done]
    out.parent.mkdir(parents=True, exist_ok=True)
    for i, cid in enumerate(sample, 1):
        com = state.policy.commitment(cid)
        with engine(dsn).connect() as conn:
            old = sorted({r["url"] for r in _linked(conn, cid)})
            old_seconds = conn.execute(OLD_SECONDS, {"cid": cid}).scalar()
        started = time.monotonic()
        warnings: list[str] = []
        links = state.evidence_svc.find_evidence(com, warnings=warnings)
        seconds = time.monotonic() - started
        with engine(dsn).connect() as conn:
            ids = {link.evidence_id for link in links}
            new = sorted({r[0] for r in conn.execute(
                text("SELECT url FROM evidence WHERE id = ANY(:ids)"), {"ids": list(ids)})})
        row = {"commitment_id": cid, "title": com.title, "old": old, "new": new,
               "old_seconds": float(old_seconds) if old_seconds is not None else None,
               "new_seconds": round(seconds, 1), "warnings": warnings}
        with out.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        print(f"{i}/{len(sample)} {seconds:5.1f}s old {len(old)} new {len(new)} "
              f"overlap {len(set(old) & set(new))}  {com.title[:60]}")


def score(path: Path) -> None:
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    dsn = os.environ["DATABASE_URL"]
    found = {"old": 0, "new": 0}
    judged = {"old": 0, "new": 0}
    unjudged = {"old": 0, "new": 0}
    relevant_total = 0
    with engine(dsn).connect() as conn:
        for row in rows:
            status = {r["url"]: r for r in _linked(conn, row["commitment_id"])}
            relevant = {u for u, r in status.items() if r["review_status"] == "accepted"
                        and r["relationship"] != "probably_unrelated"}
            relevant_total += len(relevant & (set(row["old"]) | set(row["new"])))
            for method in ("old", "new"):
                for url in row[method]:
                    r = status.get(url)
                    if r is None or r["review_status"] == "unreviewed":
                        unjudged[method] += 1
                        continue
                    judged[method] += 1
                    found[method] += url in relevant
    print(f"{len(rows)} commitments, {relevant_total} relevant sources found by either method")
    for method in ("old", "new"):
        recall = found[method] / relevant_total if relevant_total else 0
        precision = found[method] / judged[method] if judged[method] else 0
        seconds = [r[f"{method}_seconds"] for r in rows if r[f"{method}_seconds"] is not None]
        median = statistics.median(seconds) if seconds else float("nan")
        print(f"{method}: recall {recall:.2f}  precision {precision:.2f}  "
              f"({found[method]} relevant of {judged[method]} judged, {unjudged[method]} unjudged)"
              f"  median {median:.0f}s per search")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("out", type=Path)
    r.add_argument("-n", type=int, default=50)
    r.add_argument("--seed", type=int, default=7)
    s = sub.add_parser("score")
    s.add_argument("path", type=Path)
    a = p.parse_args()
    if a.cmd == "run":
        run(a.out, a.n, a.seed)
    else:
        score(a.path)


if __name__ == "__main__":
    main()
