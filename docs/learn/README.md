# Two graph walkthroughs

[3] Start with the [current playground](../../README.md#run-the-playground) for the six operations graphs. The recordings below use earlier versions. See the [version map](../../research/release/README.md#version-map).

1. [Follow an observed call](index.html). Read the source and destination in two flow records. Follow their arrows from three pods to two workloads. [Opening exchange](graph/calls-opening.m4a) · [Captioned MP4](graph/calls.mp4)
2. [What changed at 10:03?](pg-shop.html). Compare the database pod before and after one change. Look for the same link ID under two different states. [Opening exchange](graph/ready-opening.m4a) · [Captioned MP4](graph/ready.mp4)

Each page has caption controls, buttons to seek to a figure, and a timed transcript. The figures illustrate rows from the public [deploy-health fixture](../../engine/tests/Sattle.Tests/fixtures/deploy-health/records/records.ndjson). Workload counts, states and identity come from the [recorded X12 result](foundry/gkql-example.js), not from a live cluster. The [ingest rule](https://github.com/abossard/sattle/blob/bb76825/engine/definitions/acme.ops.ingest.gkql.json) shows the endpoint match.

## What to check during playback

Times below are seconds from the start of each recording, not fixture times.

| Recording | Time | Visible evidence |
| --- | ---: | --- |
| Observed call | 0.00 | r6 at 10:00:10 and r7 at 10:00:11 have different sources and the same destination. |
| | 14.40 | The selected arrow and the row both say r6. Compare its endpoint names, site and namespaces. |
| | 29.20 | The row highlights `verdict: FORWARDED`. It says nothing about an application response. |
| | 39.48 | The two pod links remain on the left. On the right, the workload projection has one `web → db` link. |
| Readiness | 0.00 | At 10:03, `Running` stays; `ready` changes from true to false. The db count falls from 1 to 0; web stays at 2. |
| | 14.48 | Compare r5 and r8: both give the same site and pod UID. |
| | 27.08 | The `Talks` link keeps its ID. Its status changes from `Healthy` to `Unhealthy`. |

## Edit the recordings

Edit the [dialogue](graph/lesson.json) and [figures](graph/panels.py) together. Use the existing Kokoro narrator and FFmpeg. On a fresh checkout, `sh docs/learn/film/setup-voice.sh` installs the narrator. The recorder also needs Node.js and `rsvg-convert` on the path. Run from the repository root:

```sh
voice=docs/learn/film/.narrator
"$voice/venv/bin/python" -B docs/learn/graph/record.py --narrator "$voice"
```

This records a listener and a guide for each exchange. It takes caption times from the voice model and holds one still per exchange. It writes the videos, captions, opening samples, posters and both pages. No engine replay or animation render is needed. Use `python3 -m http.server --bind 127.0.0.1` from the repository root to check the pages and their WebVTT tracks.

## Earlier recordings

The [earlier walkthrough](foundry/shop.mp4) and [recorded estate replay](sattle.mp4) remain available for reference. For their chapters, scripts, source links, and reproduction steps, see the [guide at its previous revision](https://github.com/abossard/sattle/blob/bb76825/docs/learn/README.md). For the local Canvas demo, see the [repository guide](../../README.md).

[3] The shop recordings use the historical 13-graph export. To check their inputs, use an empty directory and a full Git checkout. Run these commands from the repository root. Keep the historical export separate from the playground.

```sh
example=$(mktemp -d)
git archive fcf7725ff6f0292614b7e5928e9a5d3b4a1a9c2e engine docs/learn canvas/public/demo/estate | tar -C "$example" -xf -
(
  cd "$example" || exit 1
  dotnet build engine/src/Sattle.Cli -c Release
  python3 -B docs/learn/build_evidence.py
  python3 -B docs/learn/film/extract_master.py
  python3 -B docs/learn/replay_change.py
  python3 -B docs/learn/build_graph_cases.py
)
```

## Try the GQL replay

The [GQL learning page](https://abossard.github.io/sattle/docs/learn/gql/) runs
one of the [queries of the lab](../../lab/README.md#experimental-gql-health-projection-191)
in your browser. Step through its timeline. It shows why a late CPU reading does
not change health until the reading arrives. GitHub Pages builds the replay from the same
query that the lab uses, with a synthetic capture.

To serve the replay locally, first install the Python dependencies of the lab as shown
in the lab README. Make sure that Node.js and npm are installed. Then run these commands from the repository root:

```sh
repo="$(git rev-parse --show-toplevel)"
preview="$(mktemp -d)"
npm --prefix "$repo/docs/learn/gql" ci --ignore-scripts
cp -R "$repo/brainstorm/dist/." "$preview"
"$HOME/.venvs/sattle-gql/bin/python" -B "$repo/scripts/package-learn.py" \
  "$preview" https://github.com/abossard/sattle/blob/main/
python3 -m http.server 8398 --bind 127.0.0.1 --directory "$preview"
```

Open [the local GQL replay](http://127.0.0.1:8398/docs/learn/gql/).
