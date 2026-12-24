# Agent rules

- **Reuse before inventing.** Before adding a component, helper, or
  abstraction, look for the existing one in `src/paper_trail/`
  (services/repositories/ml, the review app in `frontend/`). Extend what's there rather
  than building a parallel version.
- **Prefer established OSS over bespoke code.** If a problem is already
  solved by a dependency in `pyproject.toml` (or a small,
  well-maintained addition), use it — don't hand-roll equivalents.
  Deliberate exceptions exist (e.g. `ml/entities.py` parses money with regexes
  on purpose, exact and checkable); match them, don't repeat them. This rule wins over
  Ponytail's advice against adding dependencies.
- Before calling a library, check the real signature or docs of its installed version.
- Report only checks you actually ran, and say what you didn't check.
- Keep diffs focused; match the conventions of the file you're in.
- Checks: `make check` runs what CI gates on (pytest, ty, the pre-commit hooks: ruff, uv-lock,
  the frontend's lint, knip, tests and build, and the generated API types). `uvx
  pre-commit install` runs the hooks on every commit. Database changes go
  in a new numbered file under `db/sql/` plus an Alembic revision, never an edit.
- **Docs live in the GitHub wiki only** (`unnobatroo/paper-trail.wiki`): update it
  with behaviour changes, don't add markdown docs to the repo. Deployment data
  (sources, domains, places) belongs in the database or untracked env files.
- **The review app is a thin React frontend** (`frontend/`: Vite, React, TypeScript, shadcn/ui).
  It only presents what the REST API returns and sends the reviewer's decisions back, so a
  rule lives in the api (services/), never in the frontend. Its API types are generated from
  the api's OpenAPI schema (`make api-types`). Build it from shadcn/ui components, not
  hand-written markup and CSS.
