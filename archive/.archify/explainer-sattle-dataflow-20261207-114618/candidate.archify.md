# Sattle data flow {#sattle-dataflow}

Sattle reads each source record into signed row data. A projection reads changes in rows and graphs, then writes a new graph state. Canvas applies each committed change, then builds the tree view in memory.

- A weight of `+1` adds support. A weight of `-1` removes support.
- A patch changes the structure of a graph. A window carries a time-indexed measurement and does not create a graph revision.
- The ontology declares types, hierarchy edges, and state properties. Canvas reads these declarations to build the view.

@answer scope="A record reaches Canvas. Health rolls up in two ways."
@meta locale=en style=product quality_profile=showcase repo_url=https://github.com/abossard/sattle repo_revision=d2b772f300132bd830a0850357d6e17730a4f619

@source capture title="How the capture reader feeds replay" path=engine/src/Sattle.Runtime/Replay.cs lines=41:113
@source records title="How the record adapter writes changes" path=engine/src/Sattle.Runtime/RecordAdapter.cs lines=32:108
@source record-weight title="How the adapter writes row weights" path=engine/src/Sattle.Runtime/RecordAdapter.cs lines=159:176
@source ingest title="How the tutorial ingests rows" path=engine/tutorial/tutorial.ingest.gkql.json lines=121:270
@source space title="How tutorial graphs depend on one another" path=engine/tutorial/tutorial.module.gkql.json lines=475:503
@source gkql title="How GKQL becomes operator facts" path=engine/src/Sattle.Gkql/GkqlSource.cs lines=104:177
@source plan title="How the engine builds operator plans" path=engine/src/Sattle.Runtime/Engine.cs lines=135:259
@source epoch title="How the engine runs one epoch" path=engine/src/Sattle.Runtime/Engine.cs lines=445:652
@source output title="How output counts the rows that give support" path=engine/src/Sattle.Runtime/Output.cs lines=479:509
@source wire title="How Canvas receives engine changes" path=engine/PROTOCOL.md lines=140:188
@source canvas title="How Canvas reads the engine" path=canvas/src/source/engine.ts lines=98:244
@source workspace title="How Canvas accepts source events" path=canvas/src/app/workspace.ts lines=37:127
@source history title="How Canvas applies patches" path=canvas/src/app/history.ts lines=18:74
@source tree-meta title="How Canvas reads tree metadata" path=canvas/src/source/presentation.ts lines=12:99
@source tree-build title="How Canvas builds rows for the tree" path=canvas/src/app/tree-model.ts lines=106:271
@source mirror-signals title="How the mirror classifies a signal" path=lab/health-mirror/definitions/mirror.signals.gkql.json lines=8:310
@source mirror-rollup title="How the mirror rolls up health" path=lab/health-mirror/definitions/mirror.health.gkql.json lines=10:278
@source mirror-state title="How the mirror names tree state" path=lab/health-mirror/definitions/mirror.module.gkql.json lines=34:55
@source mirror-hierarchy title="How the mirror declares its hierarchy" path=lab/health-mirror/definitions/mirror.module.gkql.json lines=388:405
@source mirror-depth title="How the mirror adds more rollup levels" path=lab/health-mirror/mirror_program.py lines=18:49
@source mirror-cycle title="Why the mirror requires an acyclic graph" path=lab/health-mirror/build-space.py lines=57:81
@source health-fixpoint title="How the health model uses a fixpoint" path=lab/health-model/definitions/health.signals.gkql.json lines=2619:2928
@source health-module title="How the health model names its graph" path=lab/health-model/definitions/health.module.gkql.json lines=6:116
@source fixpoint-runtime title="How the fixpoint updates affected nodes" path=engine/src/Sattle.Runtime/Operators.cs lines=1807:1941
@source fixpoint-test title="What the staged and fixpoint test compares" path=engine/tests/Sattle.Differential/DifferentialTests.cs lines=742:801

## Where does a source change go? {#record-path span=12}

@workflow id=record-to-tree title="One record change, from source to view"
| role external | Source fact |
| role backend | Engine action |
| role database | Held state |
| role messagebus | Signed or ordered change |
| role frontend | Canvas action |
| path-record | Capture record | external | source:capture |
| path-adapter | Record adapter | backend | source:records |
| path-batch | Signed row batch | messagebus | source:record-weight |
| path-ingest | Ingest projection | backend | source:ingest |
| path-master | Master graph | database | source:epoch |
| path-derived | Derived graph | backend | source:space |
| path-source | Canvas source | frontend | source:canvas |
| path-history | Local history | database | source:history |
| path-tree | Model for tree rows | frontend | source:tree-build |
| path-record > path-adapter | payload |
| path-adapter > path-batch | signed change |
| path-batch > path-ingest | row batch |
| path-ingest > path-master | emit graph facts |
| path-master > path-derived | graph delta |
| path-master > path-source | master changes |
| path-derived > path-source | derived changes |
| path-source > path-history | snapshot and patches |
| path-history > path-tree | read view metadata |

@steps id=record-path-steps
| compare-record | Compare the record | The adapter keeps the last value by source and key. An add writes `+1`. An update writes `-1` and `+1`. A delete writes `-1`. | record-to-tree | path-adapter |
| build-master | Build the master graph | The ingestion step reads each field from a row. It writes stable identities, entity properties, relationship ends, and measurement windows. | record-to-tree | path-ingest |
| step-graphs | Step the graph space | The engine commits the master change. It then steps derived graphs in dependency order. Each graph can emit patches and window changes. | record-to-tree | path-derived |
| read-source | Read one ordered stream | Canvas reads an initial snapshot, then applies each patch in revision order. It stores the result in local history.[](source:wire) | record-to-tree | path-source |

The wire sends snapshots, patches, and window batches as separate messages. Canvas folds each graph event into local state.[](source:workspace)

## How does a projection step run? {#projection-mechanism span=12}

@workflow id=projection-step title="From a change to the next graph state"
| step-definition | GKQL file | backend | source:gkql |
| step-plan | Typed operator plan | backend | source:plan |
| step-input | Row or graph delta | messagebus | source:epoch |
| step-operators | Physical operators | backend | source:epoch |
| step-support | Output support | database | source:output |
| step-commit | Atomic commit | backend | source:epoch |
| step-next | Next graph step | backend | source:space |
| step-definition > step-plan | check and lower |
| step-plan > step-operators | operator order |
| step-input > step-operators | signed changes |
| step-operators > step-support | touched contributions |
| step-support > step-commit | resolved difference |
| step-commit > step-next | patches and windows |

At activation, the language layer parses, checks, and lowers the GKQL file to typed operator facts. The engine then compiles physical operators.

At each epoch, the engine sends changed rows or graph deltas to the operators. `Filter` and `Map` do not keep input state. `Join`, grouping, `Series`, `Rollup`, `Fold`, and `Fixpoint` keep indexed or per-key state.

Each sink writes a contribution with a signed weight. The output layer resolves the touched entities, relationships, and windows. The engine checks the patch, commits it, then applies it to graph state.

@callout id=incremental-rule level=note title="The incremental rule"
| The engine steps changed inputs through the plan. It does not rebuild the whole graph from all source rows after each record. |

## How does the health mirror reach Canvas? {#health-mirror span=12}

@workflow id=mirror-health-path title="The Canvas-ready mirror path"
| mirror-input | Observation | external | source:mirror-signals |
| mirror-rule | Signal rank | backend | source:mirror-signals |
| mirror-own | Local max rank | backend | source:mirror-rollup |
| mirror-deps | Parent child impact | database | source:mirror-rollup |
| mirror-stages | Staged rollup | backend | source:mirror-rollup |
| mirror-graph | Health graph | database | source:mirror-state |
| mirror-tree | Tree view in Canvas | frontend | source:mirror-hierarchy |
| mirror-input > mirror-rule | apply thresholds |
| mirror-rule > mirror-own | own signal ranks |
| mirror-own > mirror-stages | local state |
| mirror-deps > mirror-stages | mapped child state |
| mirror-stages > mirror-graph | rolled state |
| mirror-graph > mirror-tree | read hierarchy |

The mirror maps health values to this order: `0 Unknown`, `1 Healthy`, `2 Degraded`, and `3 Unhealthy`. Each entity starts with the maximum rank of its own signals.

The dependency rollup runs in bottom-up stages. `Standard` keeps the child rank. `Limited` maps rank `3` to `2` and rank `2` to `1`. The projection drops a `Suppressed` edge.

The authored program has three dependency stages. The materializer repeats that stage block for deeper graphs. The mirror builder rejects a dependency cycle before it creates the depth-bounded program.[](source:mirror-depth) [](source:mirror-cycle)

The output marks `state` as rolled-up state, `ownState` as local state, and `DependsOn` as the hierarchy. Canvas therefore has both the graph and the instructions to build its tree.

## How does the fixpoint form differ? {#health-fixpoint span=12}

@workflow id=fixpoint-health-path title="How the fixpoint rolls up health"
| fixpoint-rows | Five row types | external | source:health-module |
| fixpoint-signals | Computed signals | backend | source:health-fixpoint |
| fixpoint-own | Local max rank | backend | source:health-fixpoint |
| fixpoint-edges | Parent child impact | database | source:health-fixpoint |
| fixpoint-solver | Fixpoint solver | backend | source:fixpoint-runtime |
| fixpoint-graph | Entity graph | database | source:health-module |
| fixpoint-rows > fixpoint-signals | aggregate readings |
| fixpoint-signals > fixpoint-own | signal ranks |
| fixpoint-own > fixpoint-solver | own values |
| fixpoint-edges > fixpoint-solver | dependency values |
| fixpoint-solver > fixpoint-graph | final ranks |

The health model uses a different source contract and one master projection. It has five raw row types and computes all signal ranks inside that projection.

Its fixpoint solves `Z(parent) = max(own(parent), mapped Z(child))`. The solver starts affected nodes at zero and raises each rank until no dependency can raise it.

The impact maps are `[0,1,1,2]` for `Limited` and `[0,1,1,1]` for `Suppressed`. This means that the fixpoint form can raise an `Unknown` parent to `Healthy` through a `Suppressed` child.

The fixpoint keeps reverse edges. A changed child names its affected ancestors. The solver updates that set and permits cycles. It emits a row only when a node's final rank changes.

| Property | Health mirror | Health model |
| --- | --- | --- |
| Rollup | Materialized stages | One `Fixpoint` |
| `Suppressed` | Drops the edge | Maps the child to rank `1` |
| Dependency graph | Acyclic and depth bounded | Cycles are allowed |
| Canvas contract | Declares tree state and hierarchy | Does not declare this metadata |

@callout id=health-proof level=note title="The proof boundary"
| One differential test compares a staged plan with a `Fixpoint` on a synthetic three-level graph. It uses `Full` and `Limited`, not the two lab programs and not `Suppressed`. |

The health-model module emits entities and `Contains` relationships, but it does not declare Canvas tree metadata.[](source:health-module) Use the mirror contract when the output must render as a Canvas tree.[](source:mirror-state) [](source:mirror-hierarchy)

## Where should I make a change? {#change-layer span=12}

| Goal | Change this layer | Check this result |
| --- | --- | --- |
| Add or change a source field | Row type and record adapter | Signed row behavior |
| Change facts in the master graph | Ingestion projection | Entity and relationship output |
| Add a derived view | GKQL verbs, wires, and graph binding | Patches and lineage |
| Change health policy | Signal rule and rollup definition | State and impact parity |
| Change only the display | Ontology metadata and Canvas tree model | Tree rows and patch handling |
