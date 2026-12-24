#!/usr/bin/env bash
# Second opinion on a pull request from Gemini, through Google's Antigravity CLI (`agy`)
# and the signed-in Google plan. It only reads and prints findings: nothing is posted.
#
#   scripts/ops/review_pr.sh 134 [model]     models: `agy models`
#
# A small fix may merge on this review and the required checks. A big or risky change waits for
# CodeRabbit too. Check each finding against the code first: some are wrong.
#
# Gemini sees a throwaway copy of the pull request's files, never this checkout, so an
# untracked .env can't reach it. The copy sits in subfolders because agy loads AGENTS.md,
# hooks and skills from its start folder, and a pull request must not bring its own.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
pr=${1:?usage: review_pr.sh PR_NUMBER [MODEL]}
model=${2:-gemini-4-neon-high}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git fetch --quiet origin main "refs/pull/$pr/head"
head=$(git ls-remote origin "refs/pull/$pr/head" | cut -f1)
base=$(git merge-base origin/main "$head")

mkdir "$work/code" "$work/rules"
cp "$here/review_rules.md" "$work/AGENTS.md"
git archive "$head" | tar -x -C "$work/code"
# the rules come from main, so a pull request can't loosen its own review
git archive origin/main AGENTS.md .coderabbit.yaml | tar -x -C "$work/rules"
git diff "$base" "$head" -- . ':!data' ':!*.lock' >"$work/changes.diff"
git diff --name-only "$base" "$head" -- . ':!data' ':!*.lock' | sort >"$work/changed-files.txt"
gh pr view "$pr" --json title,body --jq '"# \(.title)\n\n\(.body)"' >"$work/description.md"

cat >"$work/settings.json" <<'JSON'
{
  "toolPermission": "request-review",
  "allowNonWorkspaceAccess": false,
  "useG1Credits": false,
  "permissions": {
    "deny": ["command(*)", "write_file(*)", "read_url(*)", "execute_url(*)",
             "download_url(*)", "mcp(*)", "read_file(/Users)", "read_file(/home)"]
  }
}
JSON

cat >"$work/schema.json" <<'JSON'
{
  "type": "object",
  "required": ["files_reviewed", "findings"],
  "properties": {
    "files_reviewed": {"type": "array", "items": {"type": "string"}},
    "findings": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["severity", "file", "line", "title", "failure", "evidence", "fix"],
        "properties": {
          "severity": {"type": "string", "enum": ["critical", "major", "minor", "nit"]},
          "file": {"type": "string"},
          "line": {"type": "integer"},
          "title": {"type": "string"},
          "failure": {"type": "string", "description": "what a user does or what input arrives, and what goes wrong"},
          "evidence": {"type": "string", "description": "the code read to confirm it, with file and line, callers included"},
          "fix": {"type": "string"}
        }
      }
    }
  }
}
JSON

# find-bugs, by Sentry (Apache-2.0): https://github.com/getsentry/skills, pinned to a version that was read
mkdir -p "$work/.agents/skills/find-bugs"
gh api -H 'Accept: application/vnd.github.raw' \
  'repos/getsentry/skills/contents/skills/find-bugs/SKILL.md?ref=6bc9c0e69772c3511c424a063e78f396566927dd' \
  >"$work/.agents/skills/find-bugs/SKILL.md"

prompt='Review the pull request in this folder by the rules in AGENTS.md, and work through the phases of
the find-bugs skill. The diff is already in changes.diff, so skip its git commands, and report in the
given schema instead of its output format.

First read all of changes.diff and every file in changed-files.txt. Then answer the nine questions of
AGENTS.md for each file. Then try to disprove what you found, and report every finding that stands.
Use paths as they are in changed-files.txt, and line numbers from code/.'

cd "$work"
agy -p "$prompt" --model "$model" --settings settings.json --sandbox --json-schema schema.json \
  --output-format json --print-timeout 20m </dev/null >answer.json 2>errors.txt || true

# agy can exit 0 without an answer, so the answer itself is what counts
if ! jq -e '.status == "SUCCESS" and (.structured_output.findings | type == "array")' answer.json >/dev/null 2>&1; then
  echo "No review: agy gave no usable answer." >&2
  cat errors.txt answer.json >&2
  exit 1
fi

echo "Review of #$pr at ${head:0:7} by $model"
jq -r '.structured_output.findings | sort_by(.severity as $s | ["critical","major","minor","nit"] | index($s))
  | if length == 0 then "\nNo findings." else .[] |
    "\n[\(.severity)] \(.file):\(.line)  \(.title)\n  goes wrong: \(.failure)\n  evidence: \(.evidence)\n  fix: \(.fix)" end' answer.json
skipped=$(jq -r '.structured_output.files_reviewed[]' answer.json | sort | comm -23 changed-files.txt -)
if [ -n "$skipped" ]; then printf '\nNot reviewed, by its own account:\n%s\n' "$skipped"; fi
jq -r '"\n\(.duration_seconds | round) s, \(.usage.total_tokens) tokens"' answer.json
