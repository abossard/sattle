# BossyCode review of Sattle

> **Read first:** five findings can corrupt, skip, or hide state during live
> recovery, replay, or Canvas activation. The first fix is
> [#193](https://github.com/abossard/sattle/issues/193). The complete owner list
> is in [#203](https://github.com/abossard/sattle/issues/203).

## 60-second summary

| Question | Answer | Owner |
|---|---|---|
| Can live retry corrupt recovery? | **Yes.** A downstream failure can skip one event, accept later events, and make restart disagree with the journal. | [#193](https://github.com/abossard/sattle/issues/193) |
| Can recording journal an event twice? | **Yes.** One loss count changed from 3 live to 6 after restart. | [#193](https://github.com/abossard/sattle/issues/193) |
| Can a source rename activate after rows were flushed? | **No.** Memory and durable paths both failed in the proof. | [#190](https://github.com/abossard/sattle/issues/190) |
| Can Canvas keep a graph that the new space removed? | **Yes.** Activation is not a complete replacement of `/space`. | [#197](https://github.com/abossard/sattle/issues/197) |
| Can a bad capture disappear without a rejection? | **Yes.** Invalid non-empty input can complete as an empty replay. | [#194](https://github.com/abossard/sattle/issues/194) |

### What to do next

1. **Stop downstream failures from entering source retry** (#193).
2. **Map old source rows and progress before activation** (#190).
3. **Replace Canvas space once, from the complete `/space` response** (#197).
4. **Account for invalid replay input and fail closed** (#194, #196).
5. **Align the demo, tutorial, protocol, paper, and dashboard prose** (#199, #200).

## Visual map

![Review map: input, recovery, Canvas, and the follow-up issues](visuals/bossycode-review/review-map.svg)

[Mermaid source](visuals/bossycode-review/review-map.mmd)

```mermaid
flowchart TB
  Input["1. Input<br/>Source event or capture"] --> Retain["2. Retain<br/>Journal and source history"]
  Retain --> Compute["3. Compute<br/>Engine or candidate engine"]
  Compute --> Publish["4. Publish<br/>HTTP, WebSocket, report"]
  Publish --> Reader["5. Read<br/>Canvas or documentation"]

  Input -. "invalid data" .-> InputRisk["#194 + #196<br/>Skip or misread input"]
  Retain -. "downstream failure" .-> RetryRisk["#193<br/>Skip or duplicate an event"]
  Compute -. "old binding or partial activation" .-> ActivationRisk["#190 + #197<br/>Reject activation or leave stale state"]
  Publish -. "recovery and product drift" .-> ReaderRisk["#195 + #198-#202<br/>Lose evidence or mislead the reader"]
```

## See the two failure paths

### Live recovery: where the event gets lost

![Sequence diagram of the live failure and the desired retry boundary](visuals/bossycode-review/live-recovery-sequence.svg)

[Mermaid source](visuals/bossycode-review/live-recovery-sequence.mmd)

**Current path:** the journal and checkpoint exist, processing fails, the retry
loop reads the source from the saved position, and later input continues.

**Correct path:** retry only source-read failures. Stop on recording, flushing,
processing, or store failure. Restart from the journal.

### Definition activation: why #190 fails

![Sequence diagram of source rename activation and Canvas metadata refresh](visuals/bossycode-review/activation-sequence.svg)

[Mermaid source](visuals/bossycode-review/activation-sequence.mmd)

**Current path:** retained rows keep the old source name, the candidate engine
accepts the new name, and activation fails. If activation succeeds, Canvas sees
only graphs with state diffs, not the complete new space.

**Correct path:** map retained rows and progress by adapter and row type, then
read the full `/space` after activation.

## Scope

This review assessed commit
`abd356f0d2d8f2f77e10335ad034b874e4b8347a` with the eight skills in
`abossard/bossycode`: Axiomatic Design, problem formulation, decomposition,
selection, existing-design review, Ousterhout, Simplicity, and Stop Slop.
A final rubber-duck pass challenged the evidence and conclusions.

The review covered four vertical slices:

1. recorded replay;
2. live input, journal recovery, and definition activation;
3. the engine, paper, and test claims as a proof system;
4. Canvas and the reader/dashboard path.

It did not audit every file, generated asset, fixture payload, brainstorm,
game, vendored skill, cloud adapter, or open historical issue. Cloud-only
operations and performance claims that could not be rerun remain unverified.

The review did not modify the assessed checkout. Builds, proof cases, package
installation, and generated files ran in disposable copies.

<details>
<summary><strong>Requirements and Axiomatic model</strong></summary>

## Recovered requirements

These requirements are proposed, recovered, or inferred. A repository decision
confirms a requirement only where the text names that decision.

| FR | Proposed requirement | Current evidence |
|---|---|---|
| FR1 | The same recorded inputs and definitions produce the same observable graphs. | Supported on the selected replay, differential, batch, and restart paths. |
| FR2 | A change reads and updates only the state that the declared keys touch. | Partly established by the type and differential suites; bounds on work at the target scale remain unverified. |
| FR3 | Only checked definitions run, and accepted rows preserve type, absence, weight, and identity. | Stated and broadly tested, with parser and aggregate contract gaps below. |
| FR4 | Event time, arrival time, lateness, and logical time have one replay/live meaning. | Stated and exercised by synthetic live and replay cases. |
| FR5 | A durable live input restarts without loss or duplicate application. | Supported by 45 selected recovery cases, but contradicted by the processing/store and recording paths in #193. |
| FR6 | A valid definition activates atomically and preserves every retained input under its new binding. | #190's D1 settles the behavior, but flushed rows and historical progress do not yet meet it. |
| FR7 | Canvas keeps graph membership, metadata, windows, drafts, subscriptions, and diagnostics coherent through activation and reconnect. | The activation, resync, and source-change paths have confirmed gaps in #195, #197, and #198. |
| FR8 | A reader can reproduce a documented workflow and judge the strength of each public claim. | Confirmed drift affects the demo, tutorial, protocol, README, paper status, and review dashboard. |

Constraints retained from existing decisions:

- The engine is domain neutral; use cases belong in projections.
- GKQL is the projection language.
- `SpaceHost` remains one deep lifecycle module (#158 D1).
- Reactivation remains full replay with a stated budget (#158 D2).
- A host without a journal refuses reactivation after its retained inputs exceed
  `InputRowCap`.
- GitHub issues remain the durable owner of live decisions.

## Axiomatic result

The recovered 8 by 8 FR/DP model classifies as coupled. That result is a map of
the system's cross-cutting concerns, not proof that every dependency is a
defect.

The harmful coupling is narrower:

- live recovery and definition activation share retained inputs and the journal;
- the live checkpoint is stored before downstream processing completes;
- historical source names are replayed into a candidate space that accepts the
  new names;
- Canvas recovery is split across transport sequence, per-graph history,
  windows, workspace state, URL state, and editor lifetime.

The useful decouplings are to retry source reads only, preserve the origin of
retained rows and progress, and replace a Canvas graph space through one
source-level action.

</details>

<details>
<summary><strong>All confirmed findings</strong></summary>

## Confirmed findings

### 1. Downstream live failures enter the source retry loop

**Owner:** #193

`LiveInput.Run` catches failures from source transport and downstream work in
one scope (`engine/src/Sattle.Cli/LiveInput.cs:83-106`). `LiveApply` advances the
source position before `Replay.Process` finishes
(`engine/src/Sattle.Runtime/Host.cs:437-438`).

An isolated store failure at `ChunkRows = 1` was journaled but not applied. The
current host had no graph change, the source position advanced, and a later
envelope was accepted. Restart then failed because the journal recomputed a
different patch at the stored revision.

This finding does not require abandoning journal-first ordering. The retry
catch must cover source enumeration only. Recording, flushing, processing, and
store exceptions must stop the host.

### 2. A recording failure can journal an envelope twice

**Owner:** #193

`Accept` writes the journal entry, then runs the recording callback, then applies
the envelope (`engine/src/Sattle.Runtime/Host.cs:246-252`). If recording fails
before `LiveApply`, the broad retry reads from the old source position and can
journal the envelope again.

In the controlled proof, one loss mark counted 3 in the current host and 6
after restart in the same partial window. Recording failure must be treated as
a downstream stop, with the next start repairing the recording from the
journal.

### 3. A flushed-row source rename cannot activate

**Owner:** #190

The external harness reproduced this in both a non-durable host and an in-memory
durable host. Retained `EngineInput.Rows` carry the old source name
(`Host.cs:291-313`). The fresh candidate engine accepts only the new source
(`engine/src/Sattle.Runtime/Engine.cs:445-447`), and the live replay is rebound
only after activation (`Host.cs:1162`).

The commit failed at `SpaceHost.CommitTexts` with
`The given key 'mentions' was not present in the dictionary`.

The accepted repair must preserve an adapter/row-type origin, map historical
rows and `Progress` entries, refuse unmappable rows clearly, and test a later
retraction. The review also found a crash boundary: if the `Commit` entry is
persisted without a following `CommitRefused`, restart can fail while replaying
the unpaired activation attempt.

### 4. Malformed non-empty capture lines disappear

**Owner:** #194

`ReadFile` drops a line whenever `CaptureReader.Parse` returns null
(`engine/src/Sattle.Runtime/Replay.cs:59-68,100-124`). Parsed-envelope counts
and the all-skipped check do not include parser failures
(`Replay.cs:255-261,303-307`).

A replay of one invalid JSON line completed as a successful empty run with zero
rejected records. Every non-empty line needs a file-and-line diagnostic and a
parsed/rejected outcome.

### 5. Normal-form parsers do not fail closed

**Owner:** #196

Three boundaries are inconsistent:

- `Norm.DurationNs` treats any suffix outside `ms`, `s`, and `m` as hours and
  does not check multiplication (`engine/src/Sattle.Core/Values.cs:67-72`).
- `Norm.TryParseInstant` accepts offsets such as `+24:00` and `+01:60`; year
  zero throws instead of returning false (`Values.cs:136-147`).
- `Program.ReplayOptionsOf` changes an invalid `--until` into no limit
  (`engine/src/Sattle.Cli/Program.cs:255-261`).

The external harness failed on `1d`, both invalid offsets, year zero, and invalid
`--until`.

### 6. Canvas activation is not an authoritative space replacement

**Owner:** #197

The activation event lists only graphs with non-empty state diffs
(`engine/src/Sattle.Runtime/Host.cs:1143-1156`). Canvas uses that partial list to
detect additions and then refreshes known graphs one at a time
(`canvas/src/source/engine-stream.ts:182-194`).

Controlled probes found:

- a removed graph remained in `EngineSource.info`;
- a new graph with no state edit could be missed;
- direction, editability, description, document state, role, and descriptor
  can remain stale.

Activation should read one complete `/space`, compare membership and all
metadata, and replace the source space once.

### 7. Canvas recovery fans out by graph and clears its own evidence

**Owner:** #195

A gap or `AheadOfHead` emits one `resync` per subscribed graph
(`canvas/src/source/engine-stream.ts:176-194`). Each schedules a replacement
workspace, and `source/opening` recreates the reducer state while preserving
only the editor state (`canvas/src/state/effects.ts:74,88`;
`state/reducer.ts:16`).

A three-graph gap produced three resync events and three replacement actions.
The rejection total changed from one to zero after recovery.

Recovery should emit one source-level event and preserve bounded diagnostics.

### 8. A normal source change abandons an open draft

**Owner:** #198

A non-resync `source/opening` calls `endSession`, which clears the local session
without discarding its server draft
(`canvas/src/state/effects.ts:74`; `state/editor-effects.ts:24-29`). The
ordinary editor-open path discards the old session, but source switching
bypasses that path.

Running the effects that manage production state cleared one session and called
discard zero times. Source exit must retain a reachable draft or explicitly discard it.

### 9. The default demo and walkthrough do not describe the current engine

**Owner:** #199

The current space emits six non-catalog graphs: `master`, `authored`,
`serviceTree`, `capabilities`, `readiness`, and `readinessReport`
(`engine/definitions/acme.space.module.gkql.json:38-45`).

The committed Canvas demo still contains thirteen graphs, the generator expects
obsolete health/tree/workload graphs, and `scripts/demo-replay.sh` points at
those old views. A direct replay of 2,831 synthetic records succeeded, after
which the demo guard refused to regenerate.

The root README also juxtaposes synthetic exercises with an Azure-backed guide
whose `prepare` command fails in a clean checkout without a real capture.

### 10. Reader and protocol claims have drifted

**Owner:** #200

The review found:

- the protocol says CORS is wildcard while the server restricts origins;
- retained-event text says 100,000 while the current default is 20,000;
- Canvas text still names telemetry files beside current window output;
- old per-graph subscription text sits beside the current global `graphs`
  subscription;
- `paper/README.md` says no million-node measurement exists although
  `engine/PERF.md` records one;
- the inventory names four restated statements while the status page of the paper
  says two;
- `README.md:305` links to a missing `#telemetry` anchor;
- the dashboard footer says that git supplied curated token and judgment data.

The current architecture-review is a static historical report, so #154 should
be restated around that product or closed in favor of a separate live feedback
issue.

### 11. `arg_min` ordering is inconsistent

**Owner:** #202

`arg_min(order, value)` lowers to `last(value, negate(order))`
(`engine/src/Sattle.Gkql/GkqlSource.cs:621-623`). The checker allows the
underlying `last` order contract, but negate accepts only numbers. A Catalog
load ordered by Instant failed with `Negate needs a number`.

The owner must decide and document the supported ordering types, then implement
the contract without arithmetic negation. Integer minimum-value behavior is a
separate latent boundary to test.

### 12. Canvas routes overwrite browser history

**Owner:** #201

`canvas/src/main.tsx:12-18` uses `history.replaceState` for explicit route
changes. In Chromium, changing to Graph space did not increase
`history.length`, and Back left the application instead of restoring the
previous Canvas view.

Explicit navigation should push an entry; normalization should replace one.

</details>

## Architecture assessment

### Ousterhout

`SpaceHost` is intentionally deep. Its journal, replay, activation,
subscription, and recovery behavior share one lifecycle contract. Splitting it
would expose ordering and recovery invariants to more callers and would conflict
with #158 D1.

Canvas lacks an equally deep boundary for replacing a source space. The reset
has no single owner. The transport owns sequence; the stream owns per-graph
progress; the workspace owns histories; the reducer owns summaries; the URL
coordinator owns route state; playback owns its position; and the editor session
owns draft lifetime. The useful boundary is one event that replaces the source
space.

`architecture-review/scripts/week.mjs` is a sound calculation boundary. Its
owner problem is product framing: a curated historical snapshot is being
described with the expectations of a live decision system.

### Simplicity

The most important data/action entanglement is the live checkpoint:

1. the envelope is journaled;
2. the source position and recording callbacks run;
3. engine/stateful processing runs;
4. the broad retry catches downstream failures.

The source checkpoint can stay journal-first, but source-read retry must be
separate from processing actions. Canvas state already separates immutable
summaries in the reducer from mutable histories in `Workspace`; the missing
calculation is one complete space replacement.

## Verification

### External proof harness

The harness lived outside `engine/src`, `engine/definitions`, and
`engine/tests`. It ran 14 cases:

- 13 expected-red correctness cases;
- 1 passing characterization of current retry behavior.

The red cases covered:

- two flushed-row source-rename modes;
- downstream processing/store failure;
- recording failure;
- acceptance of a later event after the skipped one;
- restart after a journal entry for activation has no refusal marker;
- invalid capture input;
- unknown duration;
- invalid offsets and year zero;
- invalid `--until`;
- `arg_min` with Instant order.

No red case was a compile, restore, or setup failure.

### Existing checks

All checks ran in disposable copies at the reviewed revision.

| Check | Result |
|---|---|
| Selected live/recovery, source rename, seal, and subscription tests | 45 passed |
| Differential suite | 659 passed |
| Focused runtime/replay/parser suites | 154 passed |
| Focused identity/window cases | 46 passed |
| #189 unit-separator, rename, and refused-commit regressions | 9 passed |
| Full tests for the engine | 1,478 passed; 2 Cosmos tests skipped |
| Canvas focused pure/UI and real-engine checks | 409 passed |
| Architecture review | 153 passed; typecheck and production build passed with full history |
| Lab capture | 207 passed |
| Direct synthetic replay | 2,831 records; six non-catalog graphs; zero rejected |
| Markdown links and anchors | 247 checked; one broken anchor |
| Stop Slop over this report | no findings |

### Not established

The review did not establish a current result for:

- Canvas 60 FPS or the full performance range;
- the real screen-reader and browser matrix;
- slow differential runs with 150 seeds;
- capture-scale suites;
- Cosmos and real Event Hubs;
- Azure lab deployment or collection;
- Cloudflare publication;
- external feedback submission.

## Ordered follow-up

1. Stop recording, flush, processing, and store failures from entering source
   retry (#193).
2. Implement #190 D1 for retained rows and progress; define unpaired commit
   recovery and verify retractions.
3. Account for malformed captures and make normal-form/replay option parsing
   fail closed (#194, #196).
4. Add atomic Canvas space replacement and global resync (#197, #195).
5. Regenerate the default demo and label the tutorial paths (#199).
6. Restate #154 and align public protocol/paper/status prose (#200).
7. Resolve draft/source exit, browser history, and the `arg_min` ordering
   contract (#198, #201, #202).

Follow-up tracker: #203.
