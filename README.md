# Paper Trail

Paper Trail checks whether a city did what its climate strategy promised. It
reads the strategy, lists every commitment with the sentence it comes from,
searches the city's official sources for evidence, and gives each match to a
person to confirm. Nothing becomes part of the record without a person's
decision.

```mermaid
flowchart LR
    PDF["strategy PDF"] --> LLM["LLM proposes commitments<br/>each with a verbatim quote"]
    LLM --> R{"quote found<br/>on the page?"}
    R -- no --> X["dropped"]
    R -- yes --> H1{"person confirms"}
    H1 --> S["search the official sources<br/>and the sites' corpus"]
    S --> H2{"person judges<br/>the passage"}
    H2 --> T["paper trail:<br/>evidence, status, money"]
    S -- nothing found --> G["gap, reported as one"]
```

![The Overview: commitments with a paper trail, the funnel from promises read to confirmed evidence, and what the sources say](https://raw.githubusercontent.com/wiki/unnobatroo/paper-trail/images/overview.png)

A read-only demo with the strategy of Józsefváros (District VIII of Budapest)
runs at <https://paper-trail-demo.vercel.app>.

## What you can do with it

The app has two views. **Overview** answers one question for a policymaker:
is the strategy being delivered? **Review** is where people build that record.

- See how far the checking has come, from promises read to confirmed evidence,
  and what the sources say about each commitment.
- Check each promise against the strategy's own page, with the quote marked.
- Compare what the strategy promised with what a source says, and choose how
  they relate: evidence it happened, supporting, budget, indirect, or
  unrelated.
- Work by keyboard: `j` and `k` to move, `c` and `r` to confirm or reject,
  `1` to `5` for the relationship, and `?` for the full list.
- Take the guided tour from **Help** on a first visit.

## How well it works

The models are measured on held-out data. For the details and caveats, see
[Models](https://github.com/unnobatroo/paper-trail/wiki/Models).

| Part | Result |
|---|---|
| Extraction | Recall 0.87, precision 0.93, F1 0.90, averaged over 6 holdout strategies the model was never tuned on (834-row gold set, 9 strategies, Hungarian and English). |
| Retrieval | Hybrid search with Postgres stemming and a reranker: nDCG@10 0.57 on the evidence benchmark. |
| Judge (optional) | Of the matches it keeps, 94% are useful, against 63% with the reranker alone. |
| Checkable filter | Keeps 48 of 50 checkable commitments and skips 28 of 40 that name no action. |
| Hardware | Runs on one 8 GB GPU: a 4-bit AWQ Qwen3-4B ([on Hugging Face](https://huggingface.co/jismailov/paper-trail-extract-4b)), an embedder, and a reranker, all self-hosted. |

## How the record stays honest

Three properties keep every claim checkable:

- Every commitment points to a page and an exact quote, and every piece of
  evidence to a URL and a passage.
- Only a person's decision changes the record. The worker's database login
  can't confirm a candidate or accept a link, triggers stop it from rewriting
  decided rows, and it won't start with a stronger login.
- Audit rules flag cancelled contracts, money that was budgeted but never
  proven spent, and work owned by a different public body. See
  [Accountability rules](https://github.com/unnobatroo/paper-trail/wiki/Accountability-Rules).

The stack is Python with FastAPI, a React app (shadcn/ui), PostgreSQL with
pgvector (which also holds the job queue), self-hosted models behind an
OpenAI-compatible gateway, and Docker Compose with Caddy.

## Run it

Start the API and the app on port 8000. You don't need an API key or a GPU:

```sh
make setup && make frontend-build && make dev
```

The documentation lives in the
[wiki](https://github.com/unnobatroo/paper-trail/wiki). Start with
[Getting started](https://github.com/unnobatroo/paper-trail/wiki/Getting-Started).
