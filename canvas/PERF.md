# Performance

Target: 100,000 nodes and 300,000 edges, smooth pan and zoom at 60 fps, hover and select in less than one frame, patches applied without a full re-layout, and telemetry that updates each node and edge at 10 to 60 ticks per second while the view holds 60 fps.

## Data set

- Synthetic cloud estate, preset `100k` in `examples/synthetic-estate/synth.ts`, seed 1.
- 99,495 nodes, 287,703 edges (subscription, cluster, VM node, namespace, workload, service, pod, with `MemberOf`, `HostedOn`, `Routes`, `Calls`).
- Plus a deterministic stream of patches for the replay test: 120 patches (322 edits) in the structural runs below, and 60 patches in the telemetry runs (the source default).
- Telemetry (section below): for each tick, 3 metrics on all 287,968 edges and 2 metrics on all 99,485 nodes, 1,062,871 values for each tick.

## Method

- `npm run build`, then `npx vite preview --port 4173`, then `npm run perf` (`scripts/perf-cdp.mjs`).
- The script starts headless Chrome with the GPU enabled (ANGLE Metal) over the DevTools protocol. It opens the app on the 100k source and waits for the layout worker to finish. Then it runs the in-page harness `window.__perf` (`src/app/perf.ts`).
- Machine: Apple M1 Max, macOS, Google Chrome headless, viewport 1440x900 at device pixel ratio 2 (2880x1800 pixels). Other work sessions shared the machine, so the numbers are different between runs. The table lists three runs.
- Frame rate: `requestAnimationFrame` to `requestAnimationFrame` intervals while code moves the camera on each frame for 5 s. One frame is 16.7 ms at 60 Hz, so p50 = 16.7 means that vsync is the limit.
  - pan: sinusoidal pan at the fitted zoom, whole graph visible.
  - zoom: continuous zoom in and out over a 30x range around the centre.
  - panZoomDeep: pan and zoom together at about 12x, labels active.
- Pick cost: `pickAt` at 2,000 random screen positions (node grid, then an edge scan when no node is hit).
- Hover handler: the time to dispatch a synthetic `pointermove` through the real handler (pick, flag update, hot buffers).
- Patch replay: reset to the snapshot, then apply the 120 patches one by one through the real pane path (history, graph, scene, incremental placement).

## Results (3 runs)

| Metric | Run 1 | Run 2 | Run 3 |
| --- | --- | --- | --- |
| Pan, fps (p50 / p99 frame) | 60.0 (16.7 / 16.8) | 44.7 (16.7 / 200) | 59.4 (16.7 / 16.8) |
| Zoom, fps (p50 / p99) | 59.2 (16.7 / 33.4) | 60.0 (16.7 / 16.8) | 55.4 (16.7 / 83.3) |
| Pan and zoom at 12x, fps | 60.0 | 59.8 | 60.0 |
| CPU time per frame, WebGL submit | 0.05 to 0.11 ms | 0.07 to 0.10 ms | 0.05 to 0.11 ms |
| CPU time per frame, label layer | 2.1 ms avg | 1.6 to 2.6 ms | 1.0 to 2.5 ms |
| Pick, avg / max | 1.41 / 8.3 ms | 1.34 / 10.0 ms | 1.36 / 7.8 ms |
| Hover handler, avg / max | 2.1 / 8.0 ms | 1.9 / 10 ms | 2.0 / 7.5 ms |
| Select (`ws.select`), sync avg / max | 0.06 / 0.4 ms | 0.08 / 0.4 ms | 0.08 / 0.4 ms |
| Patch apply, avg / max per patch | 0.07 / 0.3 ms | 0.09 / 0.2 ms | 0.09 / 0.3 ms |

- Run 2 pan has a burst of slow frames (one 267 ms frame). The CPU time of each frame stayed under 10 ms. This is contention on the shared machine, not the renderer. Run 3 zoom has one 62 ms label-layer spike (it sorts 100k label priorities again when the zoom crosses the density threshold, at most once each second).
- Hover and select: the handler work is 1 to 2 ms. The highlight appears in the next frame, so the visible latency is one frame (16.7 ms at 60 Hz) plus the handler. The time from the event to the end of the frame that shows it measured 19 to 22 ms p50 with a double rAF wait in the harness. This includes one full vsync.
- Patch replay: 0 re-layouts. 14 node positions changed across the 120 patches (the added nodes, placed next to their neighbours). Existing nodes did not move.
- Layout worker: 7.2 to 7.4 s for the full 100k force layout (60 iterations, Barnes-Hut theta 1.4, spiral seeded by breadth-first order). The first positions stream to the screen after about 0.3 s. The view is usable while the layout settles. Under heavy machine load the layout took up to 44 s. The layout runs off the main thread, and the main thread stays at 60 fps while it runs.
- Load: generate 0.15 s, index into the graph 0.18 s, first scene 0.6 s. JS heap 160 to 230 MB with the full graph and 120 patches in memory.
- Multi graph view on the 100k source (master plus the 10k-node ownership tree plus the 9.6k-node dependency graph, three WebGL contexts): the view loaded and laid out. The frame rate was not measured separately.

## What made it fast

- Instanced rendering: one draw for each pass (edges, arrowheads, nodes, plus a small "hot" pass for selection and neighbours). Positions are in a float texture that the node slot indexes. So layout progress updates one texture, not 288k edges.
- SDF shaders for node shapes and state rings. Node quads have 2 px of padding, unless a state ring is set. Before this change (7 px padding for all) zooming ran at 22 to 33 fps, because 100k quads cost about 110M fragments for each frame.
- Edge level of detail: the vertex shader culls edges that have both ends beyond one viewport side. While the camera moves, a feedback loop thins edges (hash sampled, up to 1 in 48) when frames take more than 22 ms. It restores full density 220 ms after the camera stops. Before this change, zooming in 10x cost 44 ms for each frame, almost all of it edge fill.
- Labels: priority-ordered, collision checked on a 64 px hash, capped at 320, from the spatial grid when few nodes are in view.
- Picking: uniform grid over node positions (nodes). Linear scan with bounding-box rejection (edges, 1.4 ms at 288k).

## Not measured

- Safari, Firefox, integrated or older GPUs, device pixel ratio 1, touch devices.
- The in-app browser pane of the desktop client was hidden during the session. This throttles animation frames to 1 for each second, so no numbers were taken there.
- Force layout quality at 100k: the pod layer bridges workloads and VM nodes, so the full graph settles into a dense disc. Zoomed in, it is readable. The overview does not give much information.
- A stream of patches that arrives while the user pans (only sequential replay was timed).

## Telemetry

Target: new values for each node and edge, each tick, at a stated rate, with the camera in motion, at 60 fps.

### Method

- Source `synth-100k-stream` (simulated stream over the synthetic estate). A Web Worker produces the ticks (a pure function of element and tick, five `Float32Array`s for each tick, 4.2 MB, buffers recycled). The ticks are transferred to the page, quantized to 8 bits for each metric, copied into three GPU byte channels for each target, and uploaded.
- `__perf.telemetry(hz, ms, mode)` plays the stream at `hz` ticks for each second for 5 s and measures rAF intervals.
  - `idle`: camera still, whole graph visible.
  - `pan`: camera panning, whole graph visible.
  - `zoomed`: camera at about 14x, panning, pulses animating (about 8k edges on screen).
- Same machine, Chrome and viewport as above. The costs for each tick are main-thread times that were measured in the page.

### Results (3 runs)

| Mode and rate | Run 1 fps (p99 frame) | Run 2 fps (p99) | Run 3 fps (p99) |
| --- | --- | --- | --- |
| idle, 10 ticks/s | 60.0 (16.8) | 60.0 (16.8) | 60.0 (16.8) |
| pan, 10 ticks/s | 57.0 (50.1) | 59.8 (16.8) | 60.0 (16.8) |
| pan, 30 ticks/s | 59.6 (16.8) | 59.4 (33.3) | 60.0 (16.8) |
| pan, 60 ticks/s | 53.4 (66.8) | 59.8 (16.8) | 59.4 (33.3) |
| zoomed with pulses, 10 ticks/s | 59.8 (16.8) | 59.6 (16.8) | 59.6 (16.8) |
| zoomed with pulses, 60 ticks/s | 59.8 (16.8) | 60.0 (16.8) | 59.4 (33.2) |

- The achieved rate matched the requested rate (9.8 to 10, 30.2, 61 to 62 ticks for each second). The page kept up with 60 ticks for each second, which is about 64 million values for each second.
- Main-thread cost for each tick:
  - Ingest (quantize): 0.5 to 0.7 ms for each metric batch, so about 2.7 ms for the five batches of a tick.
  - Copy into the GPU channels: 0.03 to 0.06 ms.
  - Upload and render CPU: 0.05 to 0.12 ms for each frame.
  - Generation is in the worker.
  - At 60 ticks for each second, the main thread spends about 16% of its time on telemetry.
- Run 1 pan at 10 and 60 ticks/s and run 1 static pan have a few slow frames (p99 50 to 67 ms, max 183 ms). The CPU for each frame stayed under 1 ms. This is contention on the shared machine, as in the structural runs.
- Static source with the telemetry window loaded (61 ticks) and telemetry drawn:
  - Pan: 59 to 60 fps. Zoom: 58.6 to 59.2. Pan and zoom at 12x: 56.4 to 60 (one 217 ms hiccup in run 2).
  - Timeline scrub through the stored window while panning: 55.5 to 60 fps (each frame changes the tick and uploads three edge and three node channels again).
  - Hover handler: 0.9 to 1.1 ms. Select: 0.07 ms. Patch apply: 0.09 to 0.10 ms. 0 re-layouts.
- JS heap 260 to 420 MB with 61 ticks of 3 edge and 2 node metrics stored (about 65 MB of quantized frames) plus the graph.

### What keeps it fast

- Telemetry changes one byte for each element for each channel. It never touches instance data, positions or the layout. Each tick replaces three byte buffers for each target (about 1.2 MB).
- 8-bit quantization halves GPU memory traffic against 16-bit. It lets frames be stored and uploaded as they are. The ring keeps the last 61 ticks for scrubbing.
- Pulses animate only when edges are at least 30 px long on screen and fewer than about 40k are visible. Otherwise the view redraws only on ticks. Without that limit, idle at the overview with pulses ran at 17 to 29 fps (full-density edges on each frame). The edge thinning feedback loop also applies while pulses animate.
- The view draws node ring gauges and padding only above 3 px radius, so the 100k overview has no extra fragment cost.

### Not measured (telemetry)

- Telemetry on derived graphs (none is produced).
- Sparse batches at this volume (the 100k path is dense. Sparse is for small deltas and late additions).
- Rates above 60 ticks for each second, and a real engine transport (WebSocket decode cost).
- The 17 to 29 fps case above (pulses at the overview) is avoided by the visibility limit. It is not fixed.

## Re-measurement after the engine source and the shared time axis

Same method, machine and data (`synth-100k`, `synth-100k-stream`), two runs. The runs are after the addition of the shared time axis, telemetry windows keyed by time, derived-graph telemetry and the engine source. The ownership tree and the dependency graph now also receive 5 metrics for each tick from their own workers.

| Metric | Run 1 | Run 2 |
| --- | --- | --- |
| Pan, fps (p99 frame) | 60.0 (16.8) | 57.6 (33.4) |
| Zoom, fps (p99) | 54.6 (50.0) | 58.6 (50.0) |
| Pan and zoom at 12x, fps | 60.0 | 60.0 |
| Scrub the stored window while panning (every frame moves the shared time), fps | 59.5 | 57.5 |
| Telemetry 10 ticks/s on all nodes and edges, pan, fps | 60.0 | 59.0 |
| Telemetry 60 ticks/s, pan, fps | 57.2 | 60.0 |
| Telemetry 60 ticks/s, zoomed with pulses, fps | 59.6 | 60.0 |
| Achieved telemetry rate at 60 requested | 58.0 | 61.2 |
| Ingest per metric batch, apply to GPU channels | 0.5 to 0.6 ms, 0.03 to 0.05 ms | 0.5 to 0.6 ms, 0.04 to 0.05 ms |
| Hover handler, avg | 0.94 ms | 1.07 ms |
| Patch apply, avg / max | 0.07 / 0.2 ms | 0.09 / 0.2 ms |
| JS heap | 310 to 457 MB | 302 to 441 MB |

- There is no regression against the earlier runs. The occasional slow frames (zoom p99 50 ms, one 250 ms frame in run 1) have CPU under 1 ms for each frame, as before. This is contention on the shared machine.
- The heap is higher than before (260 to 420 MB), because three telemetry rings are kept (master 61 windows, the two derived graphs 241 windows each, about 10k elements).
- Time axis cost: the build of the axis points (merge of all patch and window times) runs on each timeline update. This is once for each animation frame while telemetry streams. It is a merge of a few hundred numbers and did not show in the frame CPU.

## Engine source

Measured against the engine as run on the lab fixtures and on the newest real capture (243,457 records, master 146 revisions, 434 nodes, serviceTree 44 revisions, 61 and 9 telemetry windows), in the in-app browser through the dev proxy. The first view appeared in 100 to 160 ms after the engine answered (HTTP history, 3 graphs including the 885-node catalog, no live traffic). Live arrival over the WebSocket (patches, windows, logical time) was observed on a paced replay. The throughput of the live socket at scale was not measured. The lab data of the engine produces a few messages for each second.

## Re-measurement with the React shell

Same method, machine and data. The shell is now React 19, Fluent UI and Zustand. The WebGL view, workers and telemetry stores are unchanged, and `CanvasHost` mounts them. One run after the change below (the machine was shared, as before).

| Metric | Run |
| --- | --- |
| Pan, fps (p99 frame) | 60.0 (16.8) |
| Zoom, fps (p99) | 59.4 (33.3) |
| Pan and zoom at 12x, fps | 60.0 |
| Scrub the stored window while panning, fps | 57.5 |
| Telemetry 10 ticks/s on all nodes and edges, idle and pan, fps | 57.6, 58.6 |
| Telemetry 60 ticks/s, pan, fps (achieved rate) | 59.8 (61.4 ticks/s) |
| Telemetry 60 ticks/s, zoomed with pulses, fps (achieved rate) | 59.4 (60.8 ticks/s) |
| Ingest per metric batch, apply to GPU channels | 0.52 ms, 0.04 ms |
| Hover handler, avg | 1.7 ms |
| Patch apply, avg / max | 0.11 / 0.3 ms |
| JS heap | 308 to 470 MB |

- Finding: a first run with the shell reached only 33 ticks/s at 60 requested.
  - Cause: each telemetry apply made the pane report a change. This became a store action for each frame and rendered again the panels that select the graph version.
  - Fix: panes report changes through `data/touched`. Effects coalesce them to at most 4 summaries for each second. Patches and telemetry frames do not change the state at all (effects apply `feed/patch` and `feed/telemetry` to the runtime, and summaries are throttled to 100 and 250 ms).
  - After the fix the rates are back to the earlier numbers (above), so telemetry frames do not render React components.
- The first view of the 100k estate takes about 10 s to lay out in the worker, as before. The shell itself shows after a few hundred ms.
- Editor: the node canvas is SVG and holds tens of nodes (the health-model projections have 20 to 40 cards). It was not measured at larger sizes.
