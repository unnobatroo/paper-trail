---
name: score-search
description: Measure whether a change to Paper Trail's evidence search or extraction makes it better. Use before changing models, ranking, chunking, prompts or thresholds, and before claiming an improvement.
---

# Score the search

Measure before and after, on the same labels, with one thing changed. The top of each script says how
to run it; the wiki's [Models](https://github.com/unnobatroo/paper-trail/wiki/Models) page has the
results so far and what already failed.

| Question | Script in `scripts/ml/` |
|---|---|
| Does it rank the right passages first? | `benchmark_retrieval.py` |
| Does it find better sources on the web? | `compare_discovery.py` |
| Does it read the promises out of a strategy? | `eval_extraction.py`, with `--baseline` |
| Do the people who labelled agree? | `label_agreement.py` |

1. **Labels.** `export_evidence_gold.py` turns review decisions into a test set. Look at a sample
   first: a match accepted in bulk carries the machine's own suggestion. Labels stay in `data/eval/`,
   which Git ignores.
2. **Keep some back.** Tune on one part and score once on the other. Splitting by document is fairer
   than splitting by page.
3. **A scratch database.** `benchmark_retrieval.py` writes to the one in `DATABASE_URL`.
4. **Look at the misses**, not only the average: read what got worse.
5. **Report** both scores, the number of labels, who made them (a person or a model), and what was held
   back. On a small set, a point or two is noise. If it isn't clearly better, don't ship it.

A rented GPU or a paid API costs money: say what it will cost and wait for a yes.
