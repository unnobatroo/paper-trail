# same verbs in every repo of mine: setup, dev, test, check, fmt, clean
.PHONY: setup dev frontend-dev frontend-build api-types api-types-check test check fmt clean \
	gold-pull gold-push

setup:
	uv sync

# the api on :8000, offline stub providers unless .env says otherwise. It serves the built
# review app too (make frontend-build); run make frontend-dev beside it for hot reload
dev:
	uv run uvicorn paper_trail.api.app:app --app-dir src --reload

frontend-dev:
	npm --prefix frontend install
	npm --prefix frontend run dev

frontend-build:
	npm --prefix frontend ci
	npm --prefix frontend run build

# regenerate the frontend's API types after changing the api
api-types:
	uv run python scripts/ops/dump_openapi.py frontend/openapi.json
	npm --prefix frontend run gen:api

# fails when the generated types aren't what the api really sends (stage or commit new ones first)
api-types-check: api-types
	git diff --exit-code frontend/openapi.json frontend/src/api/schema.d.ts

test:
	uv run pytest -q

# what ci gates on
check: test
	uv run ty check
	uvx pre-commit run --all-files
	npm --prefix frontend ci
	npm --prefix frontend run lint
	npm --prefix frontend run knip
	npm --prefix frontend test
	npm --prefix frontend run build
	$(MAKE) api-types-check

# the eval answer keys and their strategy pdfs: a private Hugging Face dataset, so every
# evaluation names the revision it scored on. needs `hf auth login` with access to it.
# data/eval/ is gitignored, nothing private reaches git
GOLD_REPO ?= jismailov/paper-trail-gold
GOLD_REV ?= main
GOLD_DIR = data/eval/gold-$(GOLD_REV)
GOLD_STAGING = data/eval/.gold-staging

# each revision in a folder of its own, replaced whole only once a download succeeded: a
# failed refresh can't leave stale files looking current, nor one revision another's.
# your own files in data/eval/ are never touched
gold-pull:
	rm -rf $(GOLD_STAGING)
	hf download $(GOLD_REPO) --repo-type dataset --revision $(GOLD_REV) \
	  --local-dir $(GOLD_STAGING) --exclude "README.md" --exclude ".gitattributes"
	@ls $(GOLD_STAGING)/gold-*.jsonl >/dev/null 2>&1 || \
	  { echo "no gold-*.jsonl in $(GOLD_REPO)@$(GOLD_REV), nothing pulled"; exit 1; }
	rm -rf $(GOLD_STAGING)/.cache $(GOLD_DIR)
	mv $(GOLD_STAGING) $(GOLD_DIR)
	@echo "the gold set at $(GOLD_REV) is in $(GOLD_DIR)"

gold-push:
	hf upload $(GOLD_REPO) data/eval . --repo-type dataset --private \
	  --include "gold-*.jsonl" --include "*.pdf" --commit-message "$${MSG:-Update the gold set}"

fmt:
	uvx pre-commit run --all-files || true

clean:
	rm -rf .pytest_cache .ruff_cache frontend/dist
