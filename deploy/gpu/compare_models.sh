#!/bin/bash
# compare extraction models on one rented 48 gb gpu. run it on your own computer, from the repo:
#   bash deploy/gpu/compare_models.sh strategy.pdf questions/ out/ -p <port> root@<ip>
# on a mac, put "caffeinate -i" in front so that it doesn't fall asleep.
# questions/ holds question-inputs.jsonl, prompt.md and schema.json.
# the models run on the gpu machine (serve.sh, beside this file), everything else runs here over
# an ssh tunnel: the texts and answers never touch that machine's disk, so there is nothing to
# copy back or delete there. run it again after a failure, it goes on where it stopped.
# it doesn't end the rental: do that yourself when it says it is finished
set -euo pipefail
pdf=$1 questions=$2 out=$3
shift 3
gpu=(ssh -o ServerAliveInterval=30 "$@")
here=$(cd "$(dirname "$0")" && pwd)
port=18001

compare() {  # model revision vllm-flags
  local dir=$out/${1##*/} run="uv run python scripts/ml/compare_models.py"
  [ -e "$dir/finished" ] && return
  "${gpu[@]}" "LLM_ID=$1 LLM_FLAGS='--revision $2 ${3:-}' bash serve.sh"
  local server=(--base-url "http://127.0.0.1:$port/v1" --model "$1" --revision "$2")
  $run read "$pdf" --prompt today "${server[@]}" --out "$dir/today.json"
  $run read "$pdf" --prompt statements "${server[@]}" --out "$dir/statements.json"
  $run ask "$questions/question-inputs.jsonl" --prompt "$questions/prompt.md" \
    --schema "$questions/schema.json" "${server[@]}" --out "$dir/questions.jsonl"
  # one more command per model goes here
  touch "$dir/finished"
}

trap 'echo "the rental is still running, end it by hand" >&2; kill "${tunnel-}" 2> /dev/null' EXIT
"${gpu[@]}" 'cat > serve.sh' < "$here/serve.sh"
"${gpu[@]}" -N -o ExitOnForwardFailure=yes -L "$port:127.0.0.1:8004" &
tunnel=$!
compare jismailov/paper-trail-extract-4b d132e05257d7f5cec143b61aba364ac82d417ec3
compare google/gemma-4-31B-it-qat-w4a16-ct 52f3f65bc7a02d555763bc923bd1d9094898219d \
  --language-model-only
compare Qwen/Qwen3.8-27B-FP8 c3a462cc3d38cf351f3b26cbd763469eeb74ef81 --language-model-only
"${gpu[@]}" 'bash serve.sh stop'
echo "finished, the answers are in $out"
