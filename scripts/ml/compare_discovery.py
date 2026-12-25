"""old vs new discovery, fairly: one search each, back to back, nothing written to the app

  export DATABASE_URL=<owner dsn>
  uv run python scripts/ml/compare_discovery.py data/eval/discovery.jsonl data/eval/compare.jsonl

for each commitment of a discovery run file: the sources the search without the sites' own
record search would keep, then the ones it keeps with it, at the same moment, so both meet the
same web search. same ranking, relevance floor and top 5 as the evidence search; nothing is
recorded as a match (only fetched pages and their chunks are cached, as any search does).

the first arm to run warms the page and chunk caches the second one reads, so the two take turns
going first; the sitemap crawl, when one is configured, runs once before either is timed
"""
import argparse
import json
import time
from pathlib import Path

from common import read_jsonl

from paper_trail.bootstrap import build_state
from paper_trail.services.evidence.run import Run


def kept(svc, com, run: Run) -> tuple[list[dict], float]:
    """what the evidence search would record for the commitment, and how long it took"""
    started = time.monotonic()
    out = [{"url": p.page.url, "title": p.page.title, "relevance": p.relevance,
            "snippet": p.text[:700]}
           for p in svc.find_passages(com, svc.finder.sources_for(com), run)]
    return out, time.monotonic() - started


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("sample", type=Path, help="a discovery run file: its commitments are compared")
    p.add_argument("out", type=Path)
    a = p.parse_args()
    state = build_state()
    new = state.evidence_svc
    records = new.finder.records
    done = {row["commitment_id"] for row in read_jsonl(a.out)} if a.out.exists() else set()
    ids = [row["commitment_id"] for row in read_jsonl(a.sample)]
    for i, cid in enumerate(c for c in ids if c not in done):
        com = state.policy.commitment(cid)
        run = Run()
        new.finder.crawl(com, run)  # as find_evidence does, outside the timing
        arms = {}
        for arm in (("old", "new") if i % 2 == 0 else ("new", "old")):
            new.finder.records = records if arm == "new" else None
            arms[arm] = kept(new, com, run)
        (old_kept, old_s), (new_kept, new_s) = arms["old"], arms["new"]
        row = {"commitment_id": cid, "title": com.title, "old": old_kept, "new": new_kept,
               "old_seconds": round(old_s, 1), "new_seconds": round(new_s, 1),
               # a failed crawl or a source that was down: the comparison is incomplete
               "warnings": list(dict.fromkeys(run.warnings))}
        with a.out.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        both = {x["url"] for x in old_kept} & {x["url"] for x in new_kept}
        print(f"{i + 1} {old_s:5.1f}s/{new_s:5.1f}s old {len(old_kept)} new {len(new_kept)} "
              f"overlap {len(both)}  {com.title[:60]}", flush=True)
        for warning in row["warnings"]:
            print(f"  warning: {warning}", flush=True)


if __name__ == "__main__":
    main()
