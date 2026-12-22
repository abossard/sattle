#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
state="$root/lab/tutorial-state"
data="$state/example"
source_defs="$root/engine/tutorial"
local_defs="$state/definitions"
example="$root/engine/examples/tutorial"
project="$root/engine/src/Sattle.Cli"
dll="$project/bin/Release/net11.0/sattle.dll"

usage() {
  cat <<'EOF'
./scripts/tutorial.sh prepare
./scripts/tutorial.sh serve
./scripts/tutorial.sh verify
./scripts/tutorial.sh compare-health [entry-windows]
./scripts/tutorial.sh reset
EOF
}

require_capture() {
  if [[ ! -d "$data/records" ]]; then "$0" prepare; fi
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
    mkdir -p "$data"
    cp -R "$example/arg" "$example/azure-metrics" "$data/"
    convert_capture
    printf 'Prepared the public synthetic example.\n'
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
    node "$root/scripts/compare-tutorial-health.mjs" "$data" "$source_defs" "$dll" "$work" 4
    ;;
  compare-health)
    require_capture
    build_engine
    work="$(mktemp -d)"
    trap 'rm -rf "$work"' EXIT
    node "$root/scripts/compare-tutorial-health.mjs" "$data" "$source_defs" "$dll" "$work" "${2:-4}"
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
