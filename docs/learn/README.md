# From the master graph to system health

This is a record of a replay that the engine made before gkql became its only language. The definitions, fixtures and tests that it names are linked at commit [`fcf7725`](https://github.com/abossard/sattle/tree/fcf7725), where they were made.

[Open the walkthrough](index.html) · [Read the dialogue](foundry/transcript.md)

1. **What is Sattle doing?** A refund for order O-104 is stuck. Start with 142 illustrative records. Match identities, group related software and choose one of five views. Pick a result to see which records support it. [Explore the shop](index.html#estate) · [Architecture and sources](foundry/sources.md)
2. **Why is my webshop failing, and when did it start?** The last good database check was at 10:10 UTC. The first failed check was at 10:11. Follow the database branch to see why this is important to the shop. Step through the checks until the alarm clears. [Explore the Health Tree](index.html#rollup) · [Health query](https://github.com/abossard/sattle/blob/fcf7725/engine/definitions/acme.workload.workloadHealth.kql)
3. **How does Redis show up in the API’s Health Tree?** Web already uses Redis. After the API pod calls it, Redis also appears under the API. Compare the branches. Examine the call, endpoint and DNS records for the new dependency. [Explore System Changes](index.html#discovery) · [Structure query](https://github.com/abossard/sattle/blob/fcf7725/engine/definitions/acme.workload.workloadStructure.kql)
4. **How does GKQL turn pods and calls into a health graph?** Follow a drawn query from three pods to two workloads. Change the replay time to see what happens when the database pod loses readiness. Or pick an operation and follow its wires. [Explore GKQL](index.html#gkql) · [Executable query](https://github.com/abossard/sattle/blob/fcf7725/engine/experiments/X12-picture-c/acme.deployhealth.deploymentHealth.gkql.json)

[![The four chapter figures](foundry/chapters.jpg)](index.html)

A listener asks a question in each scene. The guide answers with a record or a measurement. Then the guide explains the idea behind it. Use the term buttons to keep a diagram on the screen. To find the dialogue and its edit link, open **Read this part of the narration**.

The Canvas developer guide has two small local exercises. In the first, follow a request, find what the ontology missed and correct the receiver in a draft. In the second, change the health policy of a kiln. Then trace a batch to the receipt that proves it finished. [Submission and coverage](../../engine/standard/README.md#try-it-in-canvas) · [Kiln and batch completion](../../engine/standard/README.md#replay-the-kiln-health-policy)

## Start locally

Open the [walkthrough](index.html) directly from disk. Or serve this checkout from the repository root.

```sh
python3 -m http.server 8397 --bind 127.0.0.1
```

While the server runs, open the [local walkthrough](http://127.0.0.1:8397/docs/learn/).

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

## The recorded pg-shop companion

[Explore the replay](pg-shop.html) · [Read its transcript](transcript.md)

The Sattle engine ran the bundled pg-shop estate. At the end of the replay, its master graph has **73 entities and 69 relationships**. Its structure query groups pod calls into service dependencies. The health query combines the resulting graph, meter readings and authored rules. [Master snapshot](../../canvas/public/demo/estate/master.final.snapshot.json) · [Eight replay figures](chapters.jpg)

The database timeline comes from the [Azure meter readings of the synthetic shop](https://github.com/abossard/sattle/blob/fcf7725/engine/tests/Sattle.Tests/fixtures/estate/azure-metrics/shop.ndjson). The first zero belongs to the **10:11 UTC** sample. Its record arrived at **10:12:01**. The running model raised the alarm at **10:13 UTC**. The **10:14 UTC** sample is the first good sample after the outage. The **10:15 UTC** sample is the second good sample in a row and meets the recovery rule. The model cleared the alarm at **10:17 UTC**. Select a check to see what the model reported after it processed the check.

The dependency chapters use local replay experiments with the same definitions and rules. Each experiment keeps the original fixture intact. It replays a temporary copy through **10:06:30 UTC**.

| Experiment | Input difference | Engine result |
| --- | --- | --- |
| Existing cache | The API deployment gets a CACHE_HOST setting that names shopcache. | During the cache incident, API and gateway change from Healthy to Degraded. The workload structure graph records the configuration setting as evidence. |
| New Azure cache | The API names offers-cache. In the comparison run, Azure Resource Graph also reports the new Redis resource. | With the matching resource row, offers-cache and its dependency appear. Its health is Unknown because this experiment has no readings for the new cache. |

Refer to the [structure query](https://github.com/abossard/sattle/blob/fcf7725/engine/definitions/acme.workload.workloadStructure.kql), [health query](https://github.com/abossard/sattle/blob/fcf7725/engine/definitions/acme.workload.workloadHealth.kql), [authored thresholds](https://github.com/abossard/sattle/blob/fcf7725/engine/tests/Sattle.Tests/fixtures/estate/authoring/rules.ndjson) and [white paper](../../paper/README.md). To open the real Canvas next to the guide, follow the [getting-started steps of the repository](../../README.md) and run `scripts/demo-replay.sh`. For the exact revision numbers in the guide, choose the static synthetic estate. A live replay can put events in different revisions.

## Reproduce the guides and films (record)

These steps ran at commit [`fcf7725`](https://github.com/abossard/sattle/tree/fcf7725). The engine on main reads gkql only, so the steps do not run there.

Both recordings are available as MP4 files with captions and chapter markers. [Four-chapter walkthrough](foundry/shop.mp4) · [Recorded pg-shop replay](sattle.mp4)

The retail graph and projection are in [case.js](foundry/case.js) and [projection.js](foundry/projection.js). The recorded companion uses the .NET 11 engine and its estate fixture. To rebuild the evidence for the companion, use these commands:

```sh
dotnet build engine/src/Sattle.Cli -c Release
python3 -B docs/learn/build_evidence.py
python3 -B docs/learn/build_graph_cases.py
python3 -B docs/learn/film/extract_master.py
python3 -B docs/learn/replay_change.py
```

## Edit the narration

Open the [retail narration script](foundry/lesson.json) or the [pg-shop narration script](film/lesson.json). Find the chapter by its title. Each entry in `cues` belongs to one moment in the animation. Edit `question` for the line of the listener. Edit `answer` for the reply of the guide. The **Five views** answer of the retail guide has one paragraph for each view. Keep the paragraphs in screen order. Then each diagram appears when the guide names it.

The guide answers with something visible. Then the guide explains the graph idea behind it. For example, the “controlled by” edge shows which deployment owns the ReplicaSet. A highlight can start on a specific phrase in the recording. If you change the words of that phrase, update its `spokenAt` cue in the [master graph drawing](foundry/journey-scene.js), the [pg-shop drawings](foundry/replay-scenes.js) or the [GKQL drawing](foundry/gkql-scene.js).

The main recording blends Michael with Fenrir for the listener. It blends Heart with Sarah for the guide. The pg-shop companion uses Michael and Heart. The [narration generator](film/build.py) has the voice blends, the speaking pace and the pauses.

On a fresh checkout, install the narrator and the film tools one time. Make sure that Python 3.12, FFmpeg, Node.js and npm are installed. Run these commands from the repository root. The first command downloads the Kokoro model and the voices into `docs/learn/film/.narrator/`. [Kokoro ONNX](https://github.com/thewh1teagle/kokoro-onnx)

```sh
sh docs/learn/film/setup-voice.sh
npm --prefix docs/learn/film ci
```

After you edit the retail script, run these commands to rebuild the recording and the film.

```sh
npm --prefix docs/learn/film run voice:retail
npm --prefix docs/learn/film run check:retail
npm --prefix docs/learn/film run render:retail
```

After you edit the pg-shop script, use the replay commands.

```sh
npm --prefix docs/learn/film run voice
npm --prefix docs/learn/film run check
npm --prefix docs/learn/film run render
```

The voice step writes the audio, the captions, the transcript and the animation timings. The render step puts that recording in the MP4. Commit the script and the rebuilt files together. Then the walkthrough and the MP4 use the same recording. The animation runtime that is included keeps its [license notice](film/vendor/gsap.min.js).
