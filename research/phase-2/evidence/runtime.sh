#!/usr/bin/env bash
# Run from repository root. Fixtures are copied only to disposable exports.
set -euo pipefail
export DOTNET_CLI_TELEMETRY_OPTOUT=1
unset SATTLE_COSMOS_EMULATOR
root=$(pwd -P)
p="$root/research/phase-2/evidence"
old="$root/research/phase-0/evidence"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
for variant in current earlier; do
  dir="$work/$variant"
  mkdir "$dir"
  git archive 69ddfcd3a942d6b71f576aaf36e5589b995f58e7 engine | tar -xf - -C "$dir"
  (
    cd -P "$dir"
    # The earlier patch replaces fill-and-no-data. It must have a separate build.
    if [[ $variant == earlier ]]; then
      git apply "$old/witnesses.patch"
      filter='FullyQualifiedName~FillOnlyObservation|FullyQualifiedName~ObserveR3Conflict'
    else
      cp "$p"/Phase2*Tests.cs engine/tests/Sattle.Differential/
      filter='FullyQualifiedName~Phase2'
    fi
    cd engine
    dotnet test tests/Sattle.Differential -c Release -p:NuGetAudit=false \
      --filter "$filter" --logger 'console;verbosity=normal'
    cd tests/Sattle.Differential/bin/Release/net11.0
    if [[ $variant == earlier ]]; then
      cp "$old/group-count.fsx" .
      dotnet fsi --quiet group-count.fsx | tee group.log
      grep -q 'reference only:' group.log
      grep -q 'engine only:' group.log
    else
      for test in algebra joined policy trace; do
        cp "$p/$test.fsx" .
        dotnet fsi --quiet "$test.fsx"
      done
    fi
  )
done
