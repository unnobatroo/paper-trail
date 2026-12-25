---
name: add-place
description: Add another district, town or country to Paper Trail. Use when setting up a new council's climate strategy, its language profile, official sources or streets.
---

# Another place

A place is data, not code. If you are about to write its name in `src/`, stop: it belongs in the
language profile or a table. One database holds one place, so start with an empty one, set up as in the
wiki's [Getting Started](https://github.com/unnobatroo/paper-trail/wiki/Getting-Started). Commands need
the owner's `DATABASE_URL`; check which database that is before each one.

1. **The strategy.** Find the adopted one on the council's own site. Note its address and the date it
   was adopted. Check that it has text and not only scanned pages, which need `PARSER=docling`.
2. **The language profile.** `src/paper_trail/ml/lang.py` explains every field. For a language we have,
   start from its file in `tests/fixtures/profiles/`; for a new one, from `en.json`. Set `place`,
   `topics`, `jurisdictions`, `council_letter` and `record_types` for this place. Take the words from
   its real documents, and have someone who speaks the language read them. Then set `SOURCE_LANGUAGE`:

   ```sh
   uv run python -m paper_trail.maintenance profile import PROFILE.json
   ```

3. **The official sources.** The council's own site first, then the utilities and offices that own what
   was promised, each with its `--jurisdiction` from the profile. The council's own progress report
   gets `--progress-report`: it is its word about itself, not independent evidence.

   ```sh
   uv run python -m paper_trail.maintenance source add URL --publisher "NAME"
   uv run python -m paper_trail.maintenance source list
   ```

4. **The streets**, from OpenStreetMap. Level 9 is a Budapest district, 8 is most towns:

   ```sh
   uv run python scripts/ops/seed_gazetteer.py "AREA" --admin-level 8
   ```

5. **A small trial.** Read the strategy, then confirm about 30 promises by hand and search for those
   only. Read every match. Wrong ones usually mean a cue in the profile or a missing source.
6. **The site.** Look at it with this data (`site-page`). Sections written for Józsefváros stay hidden.

Never confirm a promise or a match yourself: that is a person's decision. Report what a person still
has to review, and what the search could not reach.
