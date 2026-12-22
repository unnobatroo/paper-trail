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

- **See whether the strategy is being delivered.** The Overview shows how many
  promises have evidence, which deadlines have passed, and what changed since a
  day you pick.
- **Share one promise.** Each confirmed commitment has its own page, with the
  promise word for word, the strategy's page, and the confirmed sources.
- **Build the record.** In Review, you confirm promises, search for evidence,
  and judge each match, by mouse or keyboard.

New here? Take the guided tour from **Help**.

## How well it works

The models are measured on held-out data. For the details and caveats, see
[Models](https://github.com/unnobatroo/paper-trail/wiki/Models).

| Part | Result |
|---|---|
| Extraction | Recall 0.87, precision 0.93, F1 0.90, averaged over 6 holdout strategies the model was never tuned on (834-row gold set, 9 strategies, Hungarian and English). |
| Retrieval | Hybrid search with Postgres stemming and a reranker: nDCG@10 0.57 on the evidence benchmark. |
| Judge (optional) | Of the matches it keeps, 94% are useful, against 63% with the reranker alone. |
| Checkable filter | Keeps 48 of 50 checkable commitments and skips 28 of 40 that name no action. |
| Hardware | The extraction model, a [4-bit Qwen3-4B](https://huggingface.co/jismailov/paper-trail-extract-4b), fits on one 8 GB GPU. |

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

## Run it

You need Python 3.12, [uv](https://docs.astral.sh/uv/), Node 22, and Docker for
the database. You don't need a GPU or an API key.

```sh
docker run -d --name paper-trail-db -p 127.0.0.1:55432:5432 \
  -e POSTGRES_USER=paper_trail -e POSTGRES_PASSWORD=dev-only \
  -e POSTGRES_DB=paper_trail pgvector/pgvector:pg16
make setup && make frontend-build
cp .env.example .env
export DATABASE_URL=postgresql://paper_trail:dev-only@localhost:55432/paper_trail
until docker exec paper-trail-db pg_isready -h 127.0.0.1 -U paper_trail; do sleep 1; done
uv run alembic -c db/alembic.ini upgrade head
uv run python -m paper_trail.maintenance profile import tests/fixtures/profiles/hu.json
make dev
```

Open <http://localhost:8000>. The app starts empty;
[Getting started](https://github.com/unnobatroo/paper-trail/wiki/Getting-Started)
takes you through a first promise.

## Learn more

It's built with Python and FastAPI, React, and PostgreSQL. The full
documentation is in the [wiki](https://github.com/unnobatroo/paper-trail/wiki).
To find your way around the code, start with
[Project layout](https://github.com/unnobatroo/paper-trail/wiki/Project-Layout).
