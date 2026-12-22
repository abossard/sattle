# Speed of Canvas

The target is a graph of 100,000 nodes and 300,000 edges:

- The view moves and zooms at 60 frames per second.
- Canvas shows the item under the pointer, or a selection, in less than one frame.
- A patch does not start a new layout of the full graph.
- Telemetry changes each node and edge 10 to 60 times per second, and the view keeps 60 frames per second.

## Data

- The source `synth-100k` makes a synthetic cloud estate with seed 1 (`examples/synthetic-estate/synth.ts`).
- The graph has 99,495 nodes and 287,703 edges.
- Each tick of the telemetry has 1,062,871 values: 3 metrics for the edges and 2 metrics for the nodes.
- The source supplies 60 patches for the telemetry runs.

## Run the measurement

1. In `canvas`, run `npm run build`.
2. Run `npx vite preview --port 4173`.
3. In a second terminal, run `npm run perf`.

The script (`scripts/perf-cdp.mjs`) starts Chrome without a window and with the GPU. It waits for the layout, then it runs `src/app/perf.ts` in the page. Each measurement moves the camera on each frame for 5 seconds. At 60 Hz, one frame has 16.7 ms.

The command does not measure telemetry or the time slider. To measure them, give the address, the path of Chrome and the steps:

```sh
npm run perf -- "http://127.0.0.1:4173/#source=synth-100k-stream&view=data" \
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "windows(60,5000,'pan');scrub"
```

## Result

This is one run on an Apple M1 Max with macOS. Chrome had a view of 1440 by 900 points with two pixels per point. Other programs used the computer at the same time. The repository has this result since 11 November 2026 (`fa40f4a`). The commit of the run is unknown.

| Measurement | Result |
| --- | --- |
| Move the view, frames per second (99th percentile of the frame time) | 60.0 (16.8 ms) |
| Zoom, frames per second (99th percentile) | 59.4 (33.3 ms) |
| Move and zoom at 12 times, frames per second | 60.0 |
| Move the time slider and the view, frames per second | 57.5 |
| Telemetry at 10 ticks per second, view still and view in motion, frames per second | 57.6 and 58.6 |
| Telemetry at 60 ticks per second, view in motion, frames per second | 59.8 (61.4 ticks per second) |
| Telemetry at 60 ticks per second, zoomed with pulses, frames per second | 59.4 (60.8 ticks per second) |
| Read one batch of a metric, and copy it to the GPU | 0.52 ms and 0.04 ms |
| Find the item under the pointer, average | 1.7 ms |
| Apply a patch, average and maximum | 0.11 ms and 0.3 ms |
| JavaScript memory | 308 to 470 MB |

The first layout of the graph takes about 10 seconds in a worker. You can use the view during the layout.

## How the design keeps the speed

- WebGL uses one draw call for each group: the edges, the arrowheads, the nodes and the selection. The positions are in one texture. So a layout step changes one texture and not each edge.
- The vertex shader removes edges that are outside the view. While the camera moves, the view draws fewer edges if a frame takes more than 22 ms. It draws all edges again 220 ms after the camera stops.
- The view draws at most 320 labels, in the order of their priority. Labels do not cover other labels.
- A grid over the positions finds the node under the pointer.
- Telemetry changes one byte for each element and channel. It does not change positions or the layout. The view keeps the last 61 ticks.
- Pulses move only when an edge has at least 30 px on the screen and the view has fewer than about 40,000 edges.
- Patches and telemetry do not change the state of React directly. Canvas sends at most 4 summaries per second to the state.

## Not measured

- Safari, Firefox, integrated or older GPUs, one pixel per point, and touch devices.
- Patches that arrive while the view moves.
- Telemetry with few changed elements per batch, or with more than 60 ticks per second.
- The speed of the live connection with a large graph.
- The quality of the layout at 100,000 nodes. The full view is a dense disc and gives little information.
- Pulses in the full view. An earlier test without the limit had 17 to 29 frames per second.
- The projection editor with more than 40 cards.
