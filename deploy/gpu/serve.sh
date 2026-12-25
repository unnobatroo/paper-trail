#!/bin/bash
# every model on one rented 48 gb gpu (sized for an L40S).
# run it on the gpu machine; it installs vllm on first use and returns once all three answer:
#   bash serve.sh                                     # the project's 4b, embedder, reranker
#   LLM_ID=Qwen/Qwen3.8-27B-FP8 bash serve.sh         # another extraction model
#   bash serve.sh stop
# the servers only listen on the machine itself, reach them over ssh from where the app runs:
#   ssh -N -L 8002:127.0.0.1:8002 -L 8003:127.0.0.1:8003 -L 8004:127.0.0.1:8004 \
#     -p <port> root@<ip>
# not through a provider's http proxy: runpod's is public and cuts a request at 100 s
set -euo pipefail
LLM=${LLM_ID:-jismailov/paper-trail-extract-4b}
EMBED=${EMBED_ID:-Qwen/Qwen3-Embedding-0.6B}
RERANK=${RERANK_ID:-BAAI/bge-reranker-v2-m3}
WORK=${WORK_DIR:-/workspace/paper-trail-gpu}  # runpod keeps /workspace while a pod is stopped
export HF_HOME=${HF_HOME:-$WORK/huggingface}
export VLLM_API_KEY=${MODEL_API_KEY:-local}
export VLLM_NO_USAGE_STATS=1 HF_HUB_DISABLE_TELEMETRY=1  # no usage reports to vllm or hugging face

# the live processes of one server: vllm's engine is a child that can outlive its parent, so
# everything in the group setsid made counts. more pgrep flags narrow it down
members() { pgrep -r D,R,S,T -g "$@" > /dev/null; }

stop() {
  local pidfile pid try
  for pidfile in "$WORK"/*.pid; do
    [ -e "$pidfile" ] || continue
    pid=$(cat "$pidfile")
    # a pod restart reuses pids, so only a group that is still ours gets the signal
    if members "$pid" -i -f "vllm|$WORK/venv/"; then
      kill -- "-$pid" || true
      # the next model needs this one's memory, so wait until it is really gone
      for try in {1..60}; do
        members "$pid" || break
        if [ "$try" = 45 ]; then kill -9 -- "-$pid" || true; fi
        sleep 1
      done
      if members "$pid"; then echo "could not stop $pidfile" >&2; return 1; fi
    fi
    rm -f "$pidfile"
  done
}

start() {  # name port model flags...
  local name=$1 port=$2 model=$3
  shift 3
  if (exec 3<> "/dev/tcp/127.0.0.1/$port") 2> /dev/null; then
    echo "$name: something else already listens on port $port" >&2
    exit 1
  fi
  setsid "$WORK/venv/bin/vllm" serve "$model" --host 127.0.0.1 --port "$port" "$@" \
    > "$WORK/$name.log" 2>&1 < /dev/null &
  local pid=$! deadline=$((SECONDS + ${START_TIMEOUT:-3600}))  # the first start downloads it
  echo "$pid" > "$WORK/$name.pid"
  echo "$name: loading $model (log: $WORK/$name.log)"
  # one after the other: vllm measures the gpu's free memory while it starts
  until kill -0 "$pid" 2> /dev/null &&
    curl -sf -o /dev/null --max-time 5 "http://127.0.0.1:$port/health"; do
    if ! kill -0 "$pid" 2> /dev/null || [ "$SECONDS" -ge "$deadline" ]; then
      echo "$name: did not start, the end of its log:" >&2
      tail -n 30 "$WORK/$name.log" >&2
      exit 1
    fi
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
    trap stop EXIT  # a failed or interrupted start leaves nothing running
    # the shares are of the gpu's total memory
    start embed 8002 "$EMBED" --runner pooling --max-model-len 2048 --gpu-memory-utilization 0.08
    start rerank 8003 "$RERANK" --runner pooling --max-model-len 2048 --gpu-memory-utilization 0.08
    # thinking off for any model: the answer budget is 2,048 tokens and it would eat them.
    # LLM_FLAGS is split on spaces on purpose, for one model's own flags
    # not on 8001: nginx in runpod's own images listens there
    # shellcheck disable=SC2086
    start llm 8004 "$LLM" --max-model-len 16384 --max-num-seqs 16 \
      --gpu-memory-utilization "${LLM_GPU_SHARE:-0.76}" \
      --default-chat-template-kwargs '{"enable_thinking": false}' ${LLM_FLAGS:-}
    trap - EXIT
    ;;
  *) echo 'usage: serve.sh [start|stop]' >&2; exit 2 ;;
esac
