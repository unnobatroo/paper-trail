# Agent rules

What to know before you change code here. How it should look and sound is in [DESIGN.md](DESIGN.md):
read it before you touch `frontend/`, and
its table "What opens" before you add a menu, a hint, a card or a dialog. How everything works is in the
[wiki](https://github.com/unnobatroo/paper-trail/wiki); start with its
[Project Layout](https://github.com/unnobatroo/paper-trail/wiki/Project-Layout) page.

## What may never break

- **A person decides.** Models and rules suggest; nothing enters the public record until a person
  accepts it, and a new run never changes what a person decided.
- **Every claim keeps its receipt**: the exact quote with its page or address. What can't be quoted
  doesn't count.
- **Finding nothing is not proof of nothing.** Say "No evidence found yet", never that a promise was
  broken, and don't build a headline on counts of results.

## Before you write code

1. **Look here first.** Extend the service, component or hook that exists; don't build a second one.
2. **Then look for open source.** Compare maintained libraries with writing it yourself, starting
   with what `pyproject.toml` and `frontend/package.json` already have. Check the licence: it must be
   open source and fit GPL-3.0. A few lines don't need a dependency.
3. **Read the docs of the installed version** before you call a library.
4. **Then write the least that fully works.** That is what the Ponytail skill is for; where it
   argues against a dependency and rule 2 argues for one, rule 2 wins.

Some things are written by hand on purpose, such as the money parsing in `ml/entities.py`, which has
to be exact. Leave those as they are.

## Code

- Clean, readable and idiomatic, in the style of the file you are in. `services/evidence/` is the
  example: small classes with one job and a plain name, a main file that reads as ordered steps,
  and plain functions for what keeps no state. No inheritance, no pattern names, no layer for later.
- Comments are short and say why, not what.
- Rules live in the API (`services/`). The frontend shows what the API returns and sends decisions
  back. After an API change, run `make api-types`.
- A database change is a new numbered file in `db/sql/` with an Alembic revision, never an edit.
- Data about a place (sources, streets, word lists) belongs in the database, not in the code.
- Models are open ones we run ourselves. TypeSafe's Jev, the optional judge, is the one exception.
- A new tool comes with its telemetry switched off, by its own switch.

## Before you say it's done

- `make check` runs what CI runs. Say which checks you ran, and what you didn't check.
- A change to the site has been looked at, not only tested: the `site-page` skill says how.
- One task per pull request, without unrelated changes. `scripts/ops/review_pr.sh` gives a second opinion.
- Documentation lives in the wiki. Update it with the behaviour; don't add documents to the repo.

## Skills

Claude Code offers the plugins in `.claude/settings.json` once you trust the folder. With another
agent, install them from the repositories named there.

| For | Skill |
|---|---|
| Any code | `ponytail` |
| Anything in `frontend/` | `modern-web-guidance`, before writing HTML, CSS or browser code |
| React components | `vercel-react-best-practices`; its Next.js and server rules don't apply here |
| Reviewing the interface | `web-design-guidelines`; DESIGN.md wins where they differ |
| Jev, in `ml/judge.py` | `typesafe-ai` |
| A page or section of the site | `site-page` |
| Another district, town or country | `add-place` |
| Judging a change to the evidence search | `score-search` |
| Updating the public demo | `release`, only when the maintainer asks for it |

The two from Vercel are unchanged copies. Update them with
`DISABLE_TELEMETRY=1 npx skills@1.12.2 update -p`, and read what changed before you commit it.
