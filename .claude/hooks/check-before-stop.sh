#!/bin/sh
# Claude Code runs this each time Claude is about to finish: lint and types, the checks that take
# seconds. exit 2 keeps Claude working, with stderr as the reason. it never installs or syncs
# anything: a tool this checkout doesn't have is skipped with a note
# https://code.claude.com/docs/en/hooks#stop

input=$(cat)

# the checkout Claude is in now, which may be another worktree than the session started in
here=$(git rev-parse --show-toplevel 2>/dev/null)
[ -f "$here/.claude/hooks/check-before-stop.sh" ] || here=$(dirname "$0")/../..
cd "$here" || exit 0

failures=""
skipped=""

check() { # check <name> <command...>
    name=$1
    shift
    output=$("$@" 2>&1) || failures="$failures
$name failed:
$output
"
}

for tool in ruff ty; do
    if [ -x ".venv/bin/$tool" ]; then
        check "$tool" ".venv/bin/$tool" check
    else
        skipped="$skipped $tool"
    fi
done

frontend_changed() {
    base=$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD)
    ! git diff --quiet "$base" -- frontend ||
        [ -n "$(git ls-files --others --exclude-standard frontend)" ]
}

if frontend_changed; then
    if [ -d frontend/node_modules ] && command -v npm >/dev/null; then
        cd frontend || exit 0
        check "frontend types" node_modules/.bin/tsc -b
        check "frontend lint" npm run --silent lint
        cd ..
    else
        skipped="$skipped frontend"
    fi
fi

last=$(git rev-parse --git-path claude-stop-check)
if [ -z "$failures" ]; then
    rm -f "$last"
    [ -z "$skipped" ] || echo "{\"systemMessage\": \"Not checked, not installed here:$skipped\"}"
    exit 0
fi

# the same failure again, right after Claude was told about it: it can't fix this one, so stop
# asking and tell the person instead
case $input in *'"stop_hook_active":true'* | *'"stop_hook_active": true'*)
    if printf '%s' "$failures" | cmp -s - "$last"; then
        echo '{"systemMessage": "Lint or type checks still fail in this checkout."}'
        exit 0
    fi ;;
esac
printf '%s' "$failures" >"$last"

echo "checks failed" # with nothing on stdout, a "No such file" in stderr would be let through
printf '%s\n' "$failures" >&2
exit 2
