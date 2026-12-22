"""evidence retrieval benchmark: commitment -> ranked passages, through the real postgres index

  DATABASE_URL=<scratch db> MODEL_CA_BUNDLE=... uv run python scripts/ml/benchmark_retrieval.py \\
    corpus.json --qrels qrels.jsonl --model openai:Qwen/Qwen3-Embedding-0.6B \\
    --base-url https://goethe:8443/v1 --rerank-url https://goethe:8443/v1 --pool pool.jsonl

corpus: {"documents": [{"id": "d", "text": "...", "title": "..."}],
         "queries": [{"id": "q", "text": "...", "relevant": ["d"]}]}
qrels jsonl, one judgment per line, later files win: {"query": "q", "doc": "d", "grade": 0-3}
  0 unrelated, 1 related but indirect, 2 supporting, 3 direct implementation

systems: dense (cosine), hybrid (dense + lexical rrf, what prod retrieves with), rerank
(hybrid top --rerank-k re-scored by the cross-encoder, what prod shows). one chunk per doc
under bench:// urls, so point it at a scratch database. --pool writes the unjudged pairs
any system put in its top --pool-depth, that's the next labeling batch
"""
import argparse
import json
import math
import os
import time
from pathlib import Path

from common import read_jsonl
from ir_measures import RR, Judged, Measure, P, R, calc_aggregate, nDCG
from sklearn.metrics import roc_auc_score

from paper_trail.ml.embeddings import get_provider
from paper_trail.ml.rerank import get_reranker
from paper_trail.repositories.index import PostgresPageStore, PostgresVectorIndex
from paper_trail.sources.fetch import FetchedPage

CHUNK = 2400  # same as services/evidence/reading.py, part of the cache key only
# what a grade is worth to ndcg: 2^grade - 1, so a direct match counts for much more than a hint
GAINS = {0: 0, 1: 1, 2: 3, 3: 7}


def load_qrels(corpus: dict, paths: list[Path]) -> dict[str, dict[str, int]]:
    """query -> doc -> grade. inline "relevant" lists count as grade 1, files override"""
    qrels: dict[str, dict[str, int]] = {}
    for q in corpus["queries"]:
        rel = q.get("relevant", [])
        qrels[q["id"]] = dict(rel) if isinstance(rel, dict) else dict.fromkeys(rel, 1)
    for path in paths:
        for row in read_jsonl(path):
            qrels.setdefault(row["query"], {})[row["doc"]] = int(row["grade"])
    return qrels


def _measures(k: int, min_grade: int) -> dict[str, Measure]:
    """graded ndcg, binary recall/mrr/p@1 (grade >= min_grade counts), judged = labeled share
    of top k"""
    return {f"recall@{k}": R(rel=min_grade) @ k, f"mrr@{k}": RR(rel=min_grade) @ k,
            f"ndcg@{k}": nDCG(gains=GAINS) @ k, "p@1": P(rel=min_grade) @ 1,
            f"judged@{k}": Judged @ k}


def mean_metrics(orders: dict[str, list[str]], qrels: dict[str, dict[str, int]],
                 ks: tuple[int, ...], min_grade: int = 1) -> dict[str, float]:
    """the metrics at every k, averaged over the queries of `orders` (query -> docs, best first)"""
    # ir_measures sorts by score, so the place in the ranking is the score
    run = {q: {doc: -place for place, doc in enumerate(docs)} for q, docs in orders.items()}
    named = {name: m for k in ks for name, m in _measures(k, min_grade).items()}
    means = calc_aggregate(set(named.values()), {q: qrels[q] for q in orders}, run)
    return {name: round(means[m], 3) for name, m in named.items()}


def auroc(pos: list[float], neg: list[float]) -> float | None:
    """chance a relevant pair outscores an unrelated one: can a threshold say 'no evidence'"""
    if not pos or not neg:
        return None
    return float(roc_auc_score([1] * len(pos) + [0] * len(neg), pos + neg))


def _cosine(a: list[float], b: list[float]) -> float:
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b, strict=True)) / (na * nb) if na and nb else 0.0


def rank(dsn: str, corpus: dict, embedder, model: str, reranker=None, instruct: str = "",
         rerank_k: int = 20, ts_config: str = "simple",
         ) -> dict[str, dict[str, list[tuple[str, float]]]]:
    """system -> query id -> [(doc id, score)] best first"""
    pages = [FetchedPage(f"bench://{d['id']}", d["id"], d["text"]) for d in corpus["documents"]]
    store = PostgresPageStore(dsn)
    index = PostgresVectorIndex(dsn, ts_config=ts_config)
    vectors = {}
    for page in pages:
        cached = index.get(page, model, CHUNK)
        if cached is None:
            store.put(page)
            cached = [(page.text, embedder.embed([page.text])[0])]
            index.put(page, model, CHUNK, cached)
        vectors[page.title] = cached[0][1]
    out: dict[str, dict] = {"dense": {}, "hybrid": {}}
    if reranker:
        out["rerank"] = {}
    texts = {d["id"]: d["text"] for d in corpus["documents"]}
    for q in corpus["queries"]:
        qvec = embedder.embed([instruct + q["text"]])[0]
        out["dense"][q["id"]] = sorted(((d, _cosine(qvec, v)) for d, v in vectors.items()),
                                       key=lambda r: -r[1])
        hits = index.match(qvec, q["text"], model, CHUNK, pages, len(pages))
        hybrid = [(hit.page.title, 1 / r) for r, hit in enumerate(hits, 1)]
        out["hybrid"][q["id"]] = hybrid
        if reranker:
            head = hybrid[:rerank_k]
            scores = reranker.score(q["text"], [texts[d] for d, _ in head]) if head else []
            out["rerank"][q["id"]] = sorted(zip([d for d, _ in head], scores, strict=True),
                                            key=lambda r: -r[1]) + hybrid[rerank_k:]
    return out


def report(ranked: dict, qrels: dict[str, dict[str, int]], ks: tuple[int, ...],
           min_grade: int = 1) -> dict:
    """mean metrics over queries with something relevant, plus score separation"""
    answered = [q for q, g in qrels.items() if any(v >= min_grade for v in g.values())]
    result = {}
    for system, per_query in ranked.items():
        orders = {q: [d for d, _ in per_query[q]] for q in answered if q in per_query}
        row: dict = mean_metrics(orders, qrels, ks, min_grade) if orders else {}
        if system != "hybrid":  # hybrid scores are ranks, not comparable across queries
            pos, neg = [], []
            for q, scores in per_query.items():
                for d, s in scores:
                    grade = qrels.get(q, {}).get(d)
                    if grade is not None:
                        (pos if grade >= min_grade else neg).append(s)
            score = auroc(pos, neg)
            row["auroc"] = None if score is None else round(score, 3)
        result[system] = row
    return result


def pool(ranked: dict, qrels: dict[str, dict[str, int]], depth: int) -> list[dict]:
    """unjudged (query, doc) pairs in any system's top depth, deduped"""
    seen = set()
    for per_query in ranked.values():
        for q, scores in per_query.items():
            for d, _ in scores[:depth]:
                if d not in qrels.get(q, {}):
                    seen.add((q, d))
    return [{"query": q, "doc": d} for q, d in sorted(seen)]


def run(dsn: str, corpus: dict, embedder, model: str, k: int, reranker=None) -> dict:
    """the hybrid (or reranked) recall/mrr at k, kept small for tests"""
    for i, q in enumerate(corpus["queries"]):
        q.setdefault("id", str(i))
    ranked = rank(dsn, corpus, embedder, model, reranker)
    system = "rerank" if reranker else "hybrid"
    return {key: value for key, value in
            report({system: ranked[system]}, load_qrels(corpus, []), (k,))[system].items()
            if key in (f"recall@{k}", f"mrr@{k}")}


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("--qrels", type=Path, action="append", default=[])
    parser.add_argument("--model", default="hashing")
    parser.add_argument("--base-url")
    parser.add_argument("--api-key", default=os.environ.get("MODEL_API_KEY"))
    parser.add_argument("--rerank-url")
    parser.add_argument("--rerank-model", default="BAAI/bge-reranker-v2-m3")
    parser.add_argument("--rerank-k", type=int, default=20)
    parser.add_argument("--instruct", default="",
                        help="query prefix, qwen3-embedding wants 'Instruct: ...\\nQuery: '")
    parser.add_argument("--ts-config", default="hungarian", help="lexical stemmer, prod: hungarian")
    parser.add_argument("--k", type=int, nargs="+", default=[5, 10, 20])
    parser.add_argument("--min-grade", type=int, default=1,
                        help="lowest grade that counts as found evidence, 2 = skip indirect")
    parser.add_argument("--pool", type=Path, help="write unjudged top pairs here")
    parser.add_argument("--pool-depth", type=int, default=10)
    parser.add_argument("--runs", type=Path, help="write the full rankings here")
    args = parser.parse_args()
    corpus = json.loads(args.corpus.read_text())
    for i, q in enumerate(corpus["queries"]):
        q.setdefault("id", str(i))
    ids = [d["id"] for d in corpus["documents"]]
    if min(args.k) < 1 or not ids or len(ids) != len(set(ids)) or not corpus["queries"]:
        parser.error("needs k >= 1, unique document ids and some queries")
    qrels = load_qrels(corpus, args.qrels)
    if not {d for g in qrels.values() for d in g} <= set(ids):
        parser.error("qrels name documents the corpus doesn't have")
    reranker = get_reranker("goethe" if args.rerank_url else "none", args.rerank_url,
                            args.api_key, args.rerank_model, 20)
    started = time.monotonic()
    ranked = rank(os.environ["DATABASE_URL"], corpus,
                  get_provider(args.model, args.base_url, args.api_key), args.model, reranker,
                  args.instruct.replace("\\n", "\n"), args.rerank_k, args.ts_config)
    answered = sum(any(g >= args.min_grade for g in v.values()) for v in qrels.values())
    print(json.dumps({
        "systems": report(ranked, qrels, tuple(sorted(args.k)), args.min_grade),
        "min_grade": args.min_grade,
        "queries": len(corpus["queries"]), "with_relevant": answered,
        "judgments": sum(map(len, qrels.values())), "model": args.model,
        "instruct": bool(args.instruct), "ts_config": args.ts_config,
        "corpus": str(args.corpus), "qrels": [str(p) for p in args.qrels],
        "elapsed_seconds": round(time.monotonic() - started, 1)}, indent=2))
    if args.pool:
        rows = pool(ranked, qrels, args.pool_depth)
        args.pool.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
    if args.runs:
        args.runs.write_text(json.dumps(ranked, ensure_ascii=False))


if __name__ == "__main__":
    main()
