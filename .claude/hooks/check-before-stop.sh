#!/bin/sh
# Claude Code runs this each time Claude is about to finish: lint and types, the checks that take
# seconds. exit 2 keeps Claude working, with stderr as the reason; Claude Code itself ends the turn
# after eight of those in a row without a tool call. it never installs or syncs anything: a tool
# this checkout doesn't have is skipped with a note
# https://code.claude.com/docs/en/hooks#stop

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
    base=$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main 2>/dev/null) ||
        return 0 # no main to compare with: check it anyway
    ! git diff --quiet "$base" -- frontend ||
        [ -n "$(git ls-files --others --exclude-standard frontend)" ]
}

if frontend_changed; then
    cd frontend 2>/dev/null || true # deleted: both tools are skipped, earlier failures still count
    for command in "tsc -b" oxlint; do
        tool=${command%% *}
        if [ -x "node_modules/.bin/$tool" ] && command -v node >/dev/null; then
            check "$tool" node_modules/.bin/$command # unquoted, so -b is its own argument
        else
            skipped="$skipped $tool"
        fi
    done
fi

[ -z "$skipped" ] || skipped="Not checked, not installed here:$skipped"
if [ -z "$failures" ]; then
    [ -z "$skipped" ] || echo "{\"systemMessage\": \"$skipped\"}"
    exit 0
fi

echo "checks failed" # with nothing on stdout, a "No such file" in stderr would be let through
printf '%s\n' "$failures" "$skipped" >&2
exit 2
