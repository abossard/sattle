#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
data="$root/lab/tutorial-fixtures"
state="$root/lab/tutorial-state"
source_defs="$root/engine/tutorial"
local_defs="$state/definitions"
example="$root/engine/examples/tutorial"
if [[ -f "$state/public" || ! -s "$data/azure-metrics/aks.ndjson" ]]; then data="$state/example"; fi
project="$root/engine/src/Sattle.Cli"
dll="$project/bin/Release/net11.0/sattle.dll"

usage() {
  cat <<'EOF'
./scripts/tutorial.sh prepare [capture-directory]
./scripts/tutorial.sh serve
./scripts/tutorial.sh verify
./scripts/tutorial.sh compare-health [entry-windows]
./scripts/tutorial.sh live [event-hubs-namespace]
./scripts/tutorial.sh reset
EOF
}

require_capture() {
  if [[ "$data" == "$state/example" && ! -d "$data/records" ]]; then "$0" prepare; fi
  if [[ ! -s "$data/azure-metrics/aks.ndjson" || ! -s "$data/arg/resources.ndjson" ]]; then
    printf 'Run ./scripts/tutorial.sh prepare <capture-directory> first.\n' >&2
    exit 1
  fi
  if [[ ! -d "$data/records" ]]; then convert_capture; fi
}

# The engine reads record envelopes only: the collector turns the native fixtures into records under
# records/.
convert_capture() {
  rm -rf "$data/records" "$data/.records"
  python3 -B "$root/lab/collector/capture.py" "$data" "$data/.records"
  mv "$data/.records" "$data/records"
}

build_engine() {
  dotnet build -c Release "$project" --nologo --disable-build-servers -m:1 -nr:false >&2
  dotnet "$dll" check --defs "$source_defs" --plan >/dev/null
}

copy_definitions() {
  if [[ ! -d "$local_defs" ]]; then
    mkdir -p "$state"
    cp -R "$source_defs" "$local_defs"
  fi
}

case "${1:-serve}" in
  prepare)
    capture="${2:-}"
    if [[ -z "$capture" ]]; then
      data="$state/example"
      mkdir -p "$data"
      cp -R "$example/arg" "$example/azure-metrics" "$data/"
      convert_capture
      touch "$state/public"
      printf 'Prepared the public synthetic example.\n'
      exit 0
    fi
    if [[ ! -d "$capture" ]]; then
      printf 'Pass an Azure lab capture directory. See lab/README.md.\n' >&2
      exit 1
    fi
    data="$root/lab/tutorial-fixtures"
    bash "$root/lab/fixtures/build-tutorial.sh" "$capture" "$data"
    convert_capture
    rm -f "$state/public"
    ;;
  serve)
    require_capture
    build_engine
    copy_definitions
    exec dotnet "$dll" serve "$data/records" --defs "$local_defs" --space azureTutorial --write-definitions --port 5080 --speed 30 --lateness 0s
    ;;
  verify)
    require_capture
    build_engine
    work="$(mktemp -d)"
    trap 'rm -rf "$work"' EXIT
    dotnet "$dll" replay "$data/records" --defs "$source_defs" --space azureTutorial --lateness 0s --out "$work"
    if [[ "$data" == "$state/example" ]]; then
      node "$root/scripts/compare-tutorial-health.mjs" "$data" "$source_defs" "$dll" "$work" 4
    else
      node "$root/scripts/verify-tutorial.mjs" "$data" "$work" "$dll" "$source_defs"
    fi
    ;;
  compare-health)
    require_capture
    build_engine
    work="$(mktemp -d)"
    trap 'rm -rf "$work"' EXIT
    node "$root/scripts/compare-tutorial-health.mjs" "$data" "$source_defs" "$dll" "$work" "${2:-4}"
    ;;
  live)
    exec "$root/scripts/demo-live.sh" --namespace "${2:-${SATTLE_EVENTHUB_NAMESPACE:-}}"
    ;;
  reset)
    if [[ -d "$local_defs" ]]; then
      archive="$(mktemp -d "$state/reset.XXXXXX")"
      mv "$local_defs" "$archive/definitions"
      printf 'Saved edits in %s. Restart the tutorial engine.\n' "$archive"
    else
      printf 'The tutorial definitions are ready for a fresh start.\n'
    fi
    ;;
  -h|--help|help) usage ;;
  *) usage >&2; exit 2 ;;
esac
