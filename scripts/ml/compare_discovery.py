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

from paper_trail.bootstrap import build_state
from paper_trail.services.evidence_service import MIN_RELEVANCE, TOP_K, _Run


def kept(svc, com) -> tuple[list[dict], float]:
    """what the evidence search would record for the commitment, and how long it took"""
    started = time.monotonic()
    run = _Run()
    registry, domains, routed, owner = svc._sources(com)
    urls = svc._collect_urls(com, registry, domains, routed, owner, run)
    pages = [p for p in (svc._fetch_page(u, registry, domains) for u in urls) if p]
    ranked = svc._rank(com, pages, run)[:TOP_K] if pages else []
    floor = all(r[3] is None or 0.0 <= r[3] <= 1.0 for r in ranked)
    out = [{"url": page.url, "title": page.title, "relevance": relevance, "snippet": snippet[:700]}
           for page, snippet, _, relevance in ranked
           if not (floor and relevance is not None and relevance < MIN_RELEVANCE)]
    return out, time.monotonic() - started


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("sample", type=Path, help="a discovery run file: its commitments are compared")
    p.add_argument("out", type=Path)
    a = p.parse_args()
    state = build_state()
    new = state.evidence_svc
    records, new._records = new._records, None
    done = {json.loads(line)["commitment_id"] for line in a.out.read_text().splitlines()
            if line.strip()} if a.out.exists() else set()
    ids = [json.loads(line)["commitment_id"] for line in a.sample.read_text().splitlines()
           if line.strip()]
    for i, cid in enumerate(c for c in ids if c not in done):
        com = state.policy.commitment(cid)
        if new._crawler is not None:  # as find_evidence does, outside the timing
            for source in new._crawler.discover(new._sources(com)[1]):
                new._repo.upsert_official_source(source)
        arms = {}
        for arm in (("old", "new") if i % 2 == 0 else ("new", "old")):
            new._records = records if arm == "new" else None
            arms[arm] = kept(new, com)
        (old_kept, old_s), (new_kept, new_s) = arms["old"], arms["new"]
        row = {"commitment_id": cid, "title": com.title, "old": old_kept, "new": new_kept,
               "old_seconds": round(old_s, 1), "new_seconds": round(new_s, 1)}
        with a.out.open("a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
        both = {x["url"] for x in old_kept} & {x["url"] for x in new_kept}
        print(f"{i + 1} {old_s:5.1f}s/{new_s:5.1f}s old {len(old_kept)} new {len(new_kept)} "
              f"overlap {len(both)}  {com.title[:60]}", flush=True)


if __name__ == "__main__":
    main()
