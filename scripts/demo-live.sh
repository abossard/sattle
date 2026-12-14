#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
port=5080
canvas_port=5173
state="$root/tmp/discovery"
ns="${SATTLE_EVENTHUB_NAMESPACE:-}"
subscription="${SATTLE_SUBSCRIPTION:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --port) port="$2"; shift 2 ;;
    --canvas-port) canvas_port="$2"; shift 2 ;;
    --namespace) ns="$2"; shift 2 ;;
    --subscription) subscription="$2"; shift 2 ;;
    --state) state="$2"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$subscription" || -z "$ns" ]]; then
  printf 'Specify the approved --subscription and --namespace.\n' >&2
  exit 2
fi
umask 077
for tool in jq curl lsof kubectl az node dotnet; do
  command -v "$tool" >/dev/null 2>&1 || { echo "$tool is not on the PATH" >&2; exit 1; }
done
dll="$root/lab/sattle-lab/bin/Release/net11.0/sattle-lab.dll"   # the engine with the lab's Event Hubs input
kubeconfig="$root/lab/.kube/config"
defs="$root/lab/discovery/definitions"
[ -f "$dll" ] || { echo "no lab build at $dll: run dotnet build lab/sattle-lab -c Release" >&2; exit 1; }
[ -d "$root/canvas/node_modules" ] || { echo "no canvas packages: run npm --prefix canvas install" >&2; exit 1; }
[ -d "$root/lab/capture/node_modules" ] || { echo "no forwarder packages: run npm --prefix lab/capture install" >&2; exit 1; }
[ "$(az account show --query id -o tsv)" = "$subscription" ] || { echo "Select the approved subscription." >&2; exit 1; }
[ -f "$kubeconfig" ] || { echo "no $kubeconfig: see lab/README.md, Deploy" >&2; exit 1; }
dotnet "$dll" check --defs "$defs" --plan >/dev/null
KUBECONFIG="$kubeconfig" kubectl auth can-i list pods --all-namespaces | grep -qx yes
pgrep -f "node .*eh-forward.mjs" >/dev/null && { echo "A forwarder already runs. Check its scope." >&2; exit 1; }
for p in "$port" "$canvas_port"; do
  if lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then echo "port $p is in use: pick another with --port or --canvas-port" >&2; exit 1; fi
done
mkdir -p "$state"
logs="$(mktemp -d "${TMPDIR:-/tmp}/sattle-live.XXXXXX")"
engine_pid="" forwarder_pid="" canvas_pid=""
stop() {
  [ -n "$canvas_pid" ] && kill "$canvas_pid" 2>/dev/null || true
  [ -n "$forwarder_pid" ] && kill "$forwarder_pid" 2>/dev/null || true
  [ -n "$engine_pid" ] && kill "$engine_pid" 2>/dev/null || true
  wait 2>/dev/null || true
  grep -h "state digest" "$logs/engine.log" 2>/dev/null || true
  echo "stopped; logs in $logs, state in $state"
}
trap stop EXIT
trap 'exit 130' INT TERM

# wait_for LOG PATTERN PID SECONDS: until the log has the pattern, or fail when the process ends
wait_for() {
  local i=0
  until grep -q "$2" "$1" 2>/dev/null; do
    kill -0 "$3" 2>/dev/null || { echo "it stopped; last lines of $1:" >&2; tail -5 "$1" >&2; exit 1; }
    i=$((i + 1)); [ "$i" -ne $(( $4 * 2 )) ] || echo "Warning. Waiting for $2 after $4 s." >&2
    sleep 0.5
  done
}
api() { curl -s "http://127.0.0.1:$port$1"; }
# until_api PATH JQ SECONDS: until the engine's answer at PATH passes the jq test
until_api() {
  local i=0
  until api "$1" | jq -e "$2" >/dev/null 2>&1; do
    kill -0 "$engine_pid" 2>/dev/null || { echo "the engine stopped; last lines:" >&2; tail -5 "$logs/engine.log" >&2; exit 1; }
    i=$((i + 1)); [ "$i" -ne $(( $3 / 2 )) ] || echo "Warning. Waiting for $1 after $3 s." >&2
    sleep 2
  done
}

echo "1/5 engine: reads hub sattle-ingest from its saved position, else from now (log $logs/engine.log)"
dotnet "$dll" serve --live --eh-namespace "$ns" --group sattle-engine --from latest --defs "$defs" --space discovery --read-only \
  --store "sqlite=$state/space.db" --live-out "$state" --port "$port" > "$logs/engine.log" 2>&1 &
engine_pid=$!
wait_for "$logs/engine.log" "^live:" "$engine_pid" 120
echo "    serving on port $port; $(grep -m1 '^live:' "$logs/engine.log" | sed 's/^live: //')"

echo "2/5 forwarder: relists the cluster, then watches it, follows Hubble and polls metrics (log $logs/forwarder.log)"
(cd "$root/lab/capture" && exec node eh-forward.mjs --namespace "$ns" --kubeconfig "$kubeconfig" --discovery --subscription "$subscription") > "$logs/forwarder.log" 2>&1 &
forwarder_pid=$!
wait_for "$logs/forwarder.log" '"event":"relist-end","path":"/apis/apps/v1/deployments"' "$forwarder_pid" 120
echo "    relist sent: $(grep -c '"event":"relist-end"' "$logs/forwarder.log") kinds"

echo "3/5 first envelopes in the engine"
until_api /graphs/master/snapshot '.extent.entities | length > 0' 120 || exit 1
echo "    $(api /space | jq -r '.input.events') envelopes; master has $(api /graphs/master/snapshot | jq '.extent.entities | length') observations"

echo "4/5 canvas: on port $canvas_port (log $logs/canvas.log)"
(cd "$root/canvas" && ENGINE_PORT="$port" exec ./node_modules/.bin/vite --port "$canvas_port" --strictPort) > "$logs/canvas.log" 2>&1 &
canvas_pid=$!
wait_for "$logs/canvas.log" "ready in" "$canvas_pid" 60
base="http://localhost:$canvas_port"

echo "5/5 inspection"
echo "$base/#source=engine&view=data"
echo "Check the master observations and the connections graph. Transport alone cannot establish receipt or success."
echo "Press Control+C to stop the local processes."
while kill -0 "$engine_pid" 2>/dev/null; do
  sleep 60
  input="$(api /space | jq -c '.input' 2>/dev/null || true)"
  if [ -z "$input" ]; then echo "    $(date -u +%H:%M:%SZ) the engine does not answer on port $port" >&2
  elif [ "$(jq -r '.retrying // empty' <<<"$input")" != "" ]; then echo "    $(date -u +%H:%M:%SZ) the input failed and is reading again: $(jq -r '.retrying' <<<"$input")" >&2
  else echo "    $(date -u +%H:%M:%SZ) lag $(jq -r '"\(.lag.events) events, \(.lag.seconds) s"' <<<"$input")"; fi
  kill -0 "$forwarder_pid" 2>/dev/null || { echo "the forwarder stopped; last lines:" >&2; tail -5 "$logs/forwarder.log" >&2; exit 1; }
done
