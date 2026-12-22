#!/bin/bash
# every model on one rented 48 gb gpu (sized for an L40S), so no phases like goethe-phase.sh.
# run it on the gpu machine; it installs vllm on first use and returns once all three answer:
#   bash serve.sh                                     # the project's 4b, embedder, reranker
#   LLM_ID=Qwen/Qwen3.8-27B-FP8 bash serve.sh         # another extraction model
#   bash serve.sh stop
# the servers only listen on the machine itself, reach them over ssh from where the app runs:
#   ssh -N -L 8001:127.0.0.1:8001 -L 8002:127.0.0.1:8002 -L 8003:127.0.0.1:8003 \
#     -p <port> root@<ip>
# not through a provider's http proxy: runpod's is public and cuts a request at 100 s
set -euo pipefail
LLM=${LLM_ID:-jismailov/paper-trail-extract-4b}
EMBED=${EMBED_ID:-Qwen/Qwen3-Embedding-0.6B}
RERANK=${RERANK_ID:-BAAI/bge-reranker-v2-m3}
WORK=${WORK_DIR:-/workspace/paper-trail-gpu}  # runpod keeps /workspace while a pod is stopped
export HF_HOME=${HF_HOME:-$WORK/huggingface}
export VLLM_API_KEY=${MODEL_API_KEY:-local}

stop() {
  local pidfile
  for pidfile in "$WORK"/*.pid; do
    [ -e "$pidfile" ] || continue
    # the whole session setsid made: vllm's engine is a child that outlives its parent
    kill -- "-$(cat "$pidfile")" 2>/dev/null || true
    rm -f "$pidfile"
  done
}

start() {  # name port model flags...
  local name=$1 port=$2 model=$3
  shift 3
  setsid "$WORK/venv/bin/vllm" serve "$model" --host 127.0.0.1 --port "$port" "$@" \
    > "$WORK/$name.log" 2>&1 < /dev/null &
  local pid=$!
  echo "$pid" > "$WORK/$name.pid"
  echo "$name: loading $model (log: $WORK/$name.log)"
  # one after the other: each takes its share of what is free when it starts
  until curl -sf -o /dev/null "http://127.0.0.1:$port/health"; do
    kill -0 "$pid" 2>/dev/null || { tail -n 30 "$WORK/$name.log" >&2; stop; exit 1; }
    sleep 5
  done
  echo "$name: ready on port $port"
}

mkdir -p "$WORK"
case "${1:-start}" in
  stop) stop ;;
  start)
    if [ ! -x "$WORK/venv/bin/vllm" ]; then
      command -v uv >/dev/null || pip install -q uv
      uv venv -q --python 3.12 "$WORK/venv"
      uv pip install -q --python "$WORK/venv/bin/python" vllm==0.35.0
    fi
    stop
    start embed 8002 "$EMBED" --runner pooling --max-model-len 2048 --gpu-memory-utilization 0.08
    start rerank 8003 "$RERANK" --runner pooling --max-model-len 2048 --gpu-memory-utilization 0.08
    # thinking off for any model: the answer budget is 2,048 tokens and it would eat them.
    # LLM_FLAGS is split on spaces on purpose, for one model's own flags
    # shellcheck disable=SC2086
    start llm 8001 "$LLM" --max-model-len 16384 --max-num-seqs 16 \
      --gpu-memory-utilization "${LLM_GPU_SHARE:-0.76}" \
      --default-chat-template-kwargs '{"enable_thinking": false}' ${LLM_FLAGS:-}
    ;;
  *) echo 'usage: serve.sh [start|stop]' >&2; exit 2 ;;
esac
