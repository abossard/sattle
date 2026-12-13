# Offline client check

[3] Use the two [source revisions](../../../phase-1/sample.md#two-pins-for-one-candidate) and [protocol version 2](../../../phase-1/protocol.md#population-and-timing).
Keep the input and results separate from discovery. The client starts only local listeners on `127.0.0.1`.
It uses synthetic HTTP responses. It does not deploy a workload.

## Reproduction

[2] The check used Python 3.15.3, Node 26.15.0, npm 11.21.3 and Google Chrome 158.0.8127.109.
Use a local Git clone of AKS Store Demo with both revisions. Set `upstream` to its path.
Set `cache` to an npm cache with the packages from the release lock file.
Set `output` to a new private directory outside Git. Run this command from the Sattle root.

```sh
python3 -B research/release/evaluation/client/check.py "$upstream" "$cache" "$output"
python3 -B research/release/evaluation/client/test_check.py "$output"
```

[3] The [check](check.py) verifies the source tree, manifest digest and ten catalog entries.
It exports the release source from Git. It uses `npm ci` offline with package scripts disabled and runs the pinned Vite build.
The [client](client.mjs) opens separate browser contexts with empty storage and a 1,280 × 720 viewport.
It prepares each cart through the browser before the minute starts.
The cart has two units of product 1 at 9.99 each.

[3] The client selects seven slots in one minute of [the schedule](../ledger.py) with seed 20261212.
Each slot has a separate start time. There are no retries.
The browser retains the customer ID that the application selects.
Each direct request uses a new random customer ID.
The verifier requires a different nonempty string for each direct request and each checkout.
Keep the customer IDs, raw HTTP bodies and times in the private directory.

[3] The client gives a warning each 180 s while it waits for the browser. It keeps the original start and result times.
A start that the client cannot verify within 100 ms of its slot has an unknown score.
The ledger scores the 2 s and 10 s objectives separately.
A missed deadline can change the score. It does not stop the check.
An incorrect payload, route, HTTP result or cart link causes the check to fail.
The verifier writes `client.json` only after all content and traffic checks pass.
An inconsistent clock order gives a warning and an unknown score.
The [replay test](test_check.py) changes copies of the private observations. It preserves the original files.

## Evidence and limits

[2] All seven local checks gave the expected results. The maximum observed difference between the scheduled and actual start was 4.75 ms.
The two cart preparations made 30 HTTP requests in total.
In a separate replay, a 150 ms launch error gave an unknown score.
An 11 s delay gave two failed objectives and a restricted duration of 10 s.
The verifier issued warnings in both cases. It rejected a changed order item and an incorrect POST path.

[1] A second Chrome run confirmed the seven outcomes. The maximum launch difference was 10.05 ms.
The [replay test](test_check.py) compared nine cases on the same files.
Six failed with the previous verifier. All nine passed after correction.
The verifier refused a hidden card, two inconsistent HTTP results, an incorrect route and an incorrect order.
None of these failures produced a score file.

[2] Eight more cases failed with that verifier. It stopped with a key error for a missing customer ID.
It accepted a null, empty or reused ID and a Boolean product ID in the catalog, order or POST body.
It also accepted a server receipt 31 s after the client result.
After correction all 17 cases passed. The verifier checks the two order records separately.
It rejects the seven invalid payloads. The inconsistent POST time gives a warning and an unknown score.

[2] A further three controls failed before correction. A GET response after rendering and an inverted server clock both gave a successful objective.
Both now give a warning and an unknown result. The verifier checks the digest of the ten product IDs, names and prices again on replay.
It refuses a change to ID 999 even if every recorded response has the same change. All 20 cases passed on the local observations.

| Input | Expected and observed outcome |
| --- | --- |
| GET /api/products after navigation | All 10 IDs, names and prices matched. Six cards extended below the viewport. The detail click made no additional catalog request. |
| POST /api/orders after checkout | The submitted cart matched the prepared cart. HTTP 201 and the exact success dialog arrived within 2 s. |
| Direct POST / | HTTP 201 arrived within 2 s. |
| Catalog response delayed by 2.5 s | The catalog missed 2 s and met 10 s. |
| Checkout with HTTP 200 | The application showed the success dialog. The check rejected the result. |
| Direct POST / with HTTP 503 | The check rejected the result. |
| Incorrect final product ID | The names and prices could still match. The check rejected the payload. |

[3] Read `versions.json`, `cases.json`, `window.json`, `measurements.json` and `client.json` in sequence.
The catalog screenshot is `catalog.png`. The browser records navigation and the trusted checkout click.
Two consecutive animation callbacks bound the observed frame with the complete list.
This interval estimates rendering time. It cannot establish the instant when a physical display changed.
The client records the alert event and matched response separately.
It uses the later time for checkout. Direct timing starts before Fetch and ends on receipt of the response headers.

[3] The local check assumes a clock uncertainty of 2 ms in each direction. A field test requires independent calibration.
The observations do not verify the container image, nginx, a ClusterIP, an actual receiver, queue settlement or insertion.
A 201 cannot supply those labels. The [ledger](../ledger.py) keeps them unknown.
The seven controls cannot establish field quality, sustained throughput or transfer to an unfamiliar workload.
