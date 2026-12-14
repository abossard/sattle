# From two network records to one workload link

[Level 3] Two web pods send traffic to the same database pod. At 10:03 the database pod is still running. It is no longer ready.
The [synthetic records](../../engine/tests/Sattle.Tests/fixtures/deploy-health/records/records.ndjson#L37-L49) do not show whether the database answered a request.

1. [Follow an observed call](https://abossard.github.io/sattle/docs/learn/). Find the two senders and the receiver. [Opening exchange](graph/calls-opening.m4a) · [Video with captions](graph/calls.mp4)
2. [What changed at 10:03?](https://abossard.github.io/sattle/docs/learn/pg-shop.html) Compare the pod records. Check the state of the link before and after the change. [Opening exchange](graph/ready-opening.m4a) · [Video with captions](graph/ready.mp4)

## Compare the two rules

[Level 2] The recordings show the [earlier X12 result](foundry/gkql-example.js). The [current rule](../../engine/definitions/acme.readiness.readiness.gkql.json) calculates readiness.
The [readiness test](../../engine/tests/Sattle.Tests/ReadinessTests.cs#L51-L61) checks the same example with two thresholds.
The table shows the default threshold. Each workload needs at least one ready pod.

| Evidence | Earlier recording | Current replay with `--chunk 50` |
| --- | --- | --- |
| Two ready web pods and one ready database pod | `Healthy` | `Ready` at revision 3 |
| Two ready web pods and no ready database pod | `Unhealthy` | `NotReady` at revision 4 |

[Level 2] With `--chunk 50`, the link keeps its identity at revision 4. With `--chunk 1`, the engine removes the link at revision 7. It adds the link again at revision 8 with the same identity and the state `NotReady`.
The [input](../../engine/tests/Sattle.Tests/fixtures/deploy-health/records/records.ndjson#L46-L49) removes record `r5` and adds `r8` at the same time. Both records describe the same pod.
In both runs the final lineage for this link has `complete: false` and no source records. Check the [matching rule](../../engine/definitions/acme.ops.ingest.gkql.json#L74) and the input together.

- [Level 1] [Run the local playground](../../README.md#run-the-playground) to examine the six graphs in Canvas. The playground uses a separate [sample](../../engine/tests/Sattle.Tests/fixtures/estate/).
- [Level 1] [Check a recorded Azure Monitor reading](../../EVIDENCE.md#phase-4-browser-checks). Follow a late correction and a withdrawal in Canvas.
- [Level 3] [Check the limit of the order experiment](../../EVIDENCE.md#phase-5-decision). The available records cannot identify which delivery caused an insertion. The Azure field study is still open.

## What to check during playback

[Level 2] The times in the second column are seconds from the start of each recording.

| Recording | Time | Visible evidence |
| --- | ---: | --- |
| Observed call | 0.00 | r6 at 10:00:10 and r7 at 10:00:11 have different sources and the same destination. |
| | 14.40 | The selected arrow and the row both say r6. Compare its endpoint names, site and namespaces. |
| | 29.20 | The row highlights `verdict: FORWARDED`. It says nothing about an application response. |
| | 39.48 | The two pod links remain on the left. On the right, the workload projection has one `web → db` link. |
| Readiness | 0.00 | At 10:03, `ready` changes from true to false. The ready count for `db` falls from 1 to 0. The count for `web` stays at 2. |
| | 14.48 | Compare r5 and r8. Both give the same site and pod identifier. |
| | 27.08 | The `Talks` link keeps its identity. Its state changes from `Healthy` to `Unhealthy`. |

## Edit the recordings

[Level 3] Edit the [dialogue](graph/lesson.json) and [figures](graph/panels.py) together.
The [setup script](film/setup-voice.sh#L7) requires `python3.12`. The recorder also requires FFmpeg, Node.js and `rsvg-convert` on the path.
From the repository root, run `sh docs/learn/film/setup-voice.sh` to install the Kokoro narrator. Then run the recorder.

```sh
voice=docs/learn/film/.narrator
"$voice/venv/bin/python" -B docs/learn/graph/record.py --narrator "$voice"
```

This records a listener and a guide for each exchange. It takes caption times from the voice model and holds one still per exchange. It writes the videos, captions, opening samples, posters and both pages. No engine replay or animation render is needed. Use `python3 -m http.server --bind 127.0.0.1` from the repository root to check the pages and their WebVTT tracks.

## Earlier recordings

[Level 3] The [shop recording](foundry/shop.mp4) and [estate recording](sattle.mp4) use the [earlier graph definitions](https://github.com/abossard/sattle/tree/fcf7725/engine/definitions).
Use the [guide for those recordings](https://github.com/abossard/sattle/blob/bb76825/docs/learn/README.md) and the [historical export](https://github.com/abossard/sattle/tree/fcf7725/canvas/public/demo/estate).
The [data flow map](https://abossard.github.io/sattle/docs/learn/data-flow/) shows the implementation at [d2b772f](https://github.com/abossard/sattle/tree/d2b772f).

## Try the GQL replay

[Level 1] Open the [browser replay](https://abossard.github.io/sattle/docs/learn/gql/). Select **Before delivery** and then **Late reading arrives**.
The state changes from `HEALTHY` to `CRITICAL` when the 97% reading arrives at 10:03.
This separate experiment runs the [lab query](../../lab/gql/projection.gql) in Grafeo with [synthetic data](gql/scenario.json).

To run the replay locally, install the [Python packages for the lab](../../lab/README.md#experimental-gql-health-projection-191), Node.js and npm.
Run these commands from the repository root.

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
