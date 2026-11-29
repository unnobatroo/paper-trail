## Paper Trail

**Did a city actually do what its climate strategy promised?**

Paper Trail reads the strategy, pulls out every commitment with a verbatim quote as proof,
searches the official sources for evidence, and hands everything to a person to confirm.
Nothing reaches the public record without a human click.

```mermaid
flowchart LR
    PDF["strategy PDF"] --> LLM["LLM proposes commitments<br/>each with a verbatim quote"]
    LLM --> R{"quote found<br/>on the page?"}
    R -- no --> X["dropped"]
    R -- yes --> H1{"person confirms"}
    H1 --> S["hybrid search over<br/>official sources"]
    S --> H2{"person judges<br/>the passage"}
    H2 --> T["paper trail:<br/>evidence, status, money"]
    S -- nothing found --> G["gap, shown openly"]
```

![review workspace](https://raw.githubusercontent.com/wiki/unnobatroo/paper-trail/images/workspace.png)

**Try it:** a read-only public demo with the Józsefváros (Budapest District VIII) strategy runs at
https://paper-trail-demo.vercel.app.

## The review app

- **One stage at a time**: *To confirm*, *To search*, *To review*, *Done*, in the order a
  commitment travels, each with how many wait there
- **Checked where it was written**: beside each quote, the strategy's own page with the quote
  marked on it
- **Only real commitments**: mentions that are only a heading wait out of sight, and plan codes
  stay off the titles
- **Matches judged by comparison**: what the strategy promised beside what the source says, the
  relationship as five choices
- **Fast by keyboard**: `j`/`k` to move, `c`/`r` to confirm or reject, `1`-`5` for a
  relationship, `?` for the list; a decision opens the next item
- **Colour as signal**: green done, red rejected, amber needs attention, blue in progress,
  violet under review, always next to a word; WCAG 2.2 AA throughout

## Numbers

- **Extraction**: recall 0.87, precision 0.93, F1 0.90, macro over 6 holdout strategies the
  model was never tuned on (834-row gold set, 9 strategies, Hungarian and English).
  Error analysis took holdout recall from 0.66 to 0.86 on the same weights
  ([#24](https://github.com/unnobatroo/paper-trail/pull/24))
- **Retrieval**: dense vs hybrid vs reranked, benchmarked on 679 blind graded labels
  ([#35](https://github.com/unnobatroo/paper-trail/pull/35)). It turned out reviewer
  accepts agreed with blind grading only 58% of the time, so they're no longer used as labels
- **Runs on one 8 GB GPU**: a 4-bit AWQ Qwen3-4B
  ([on Hugging Face](https://huggingface.co/jismailov/paper-trail-extract-4b)),
  an embedder and a reranker, all self-hosted, no paid AI APIs. Search also runs CPU-only
  (model2vec), extraction needs an OpenAI-compatible LLM server

Caveats (pooled gold, small test set) are on the [Models](https://github.com/unnobatroo/paper-trail/wiki/Models) page.

## How it stays honest

- **Receipts or nothing**: every commitment points to a page and an exact quote, and
  every piece of evidence to a URL and a passage
- **Humans decide, and the database backs it up**: the worker's Postgres role can't confirm a
  candidate or accept a link, triggers stop it rewriting links and evidence a reviewer already
  decided on (reviewers can still change their minds), and it won't start with a stronger login
- **Audit rules** catch cancelled contracts, money that was budgeted but never spent, and
  work owned by a different public body ([Accountability Rules](https://github.com/unnobatroo/paper-trail/wiki/Accountability-Rules))

Stack: Python, FastAPI + a React review app (shadcn/ui), PostgreSQL + pgvector (also the job queue), Qwen3 behind
an OpenAI-compatible SGLang gateway, Docker Compose + Caddy.

## Run it

```sh
make setup && make frontend-build && make dev   # api + review app on :8000, fully offline by default
```

Read-only public demo: https://paper-trail-demo.vercel.app

All documentation lives in the **[wiki](https://github.com/unnobatroo/paper-trail/wiki)**:
start with [Home](https://github.com/unnobatroo/paper-trail/wiki), then
[Getting Started](https://github.com/unnobatroo/paper-trail/wiki/Getting-Started).
