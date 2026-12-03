# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Three audiences, with equal service (confirmed):
- Operators (platform and site reliability engineers). They open a workload graph to see if it is healthy and which part is to blame. Today they do this on the synthetic estate. In Phase 2 they do it on real Azure data.
- Researchers and reviewers, who are readers of the white paper and know mathematics. They examine graphs, their projections, revisions, lineage and change sets as worked examples of the theory.
- Projection authors. They build and edit projections in the editor (the GKQL graph and its text) and check what their output graphs hold. A project owner can also review a single rule in the Inspector, follow its finding to the source receipts, and preview a correction before publishing.

## Product Purpose
Canvas shows the master graph, its derived graphs, their revision histories and their telemetry. An author can edit the GKQL projection that made a result. A reviewer should be able to find what changed, trace a state to its evidence and check how a proposed rule would affect the graph.

## Positioning
Each view is a function of an engine output at a revision. The views are incremental graphs with lineage, a timeline over revisions, a roll-up that shows its cause relation and origins, and an editor with commands that are the edit protocol of the engine. Nothing is hand-drawn or mocked.

## Operating Context
- Sources: static engine output (the synthetic estate demo, `public/demo/estate`) or a live engine over HTTP and WebSocket.
- Views (screens): Data graph (WebGL graph, tree, document, telemetry), Graph space, Projection editor, Ontology.
- It is used on desktop at 1280 px and wider, dark and light. Sessions are long and have much reading and scrubbing.

## Capabilities and Constraints
- React with Fluent UI v9 components and tokens: a binding commitment (confirmed). The redesign stays inside Fluent.
- The graph renderer is WebGL with its own label placement. It stays.
- Redux-style store, pure transitions, actions at the edges (repository design rules).
- Terminology from the glossary (`paper/glossary.md`): source, envelope, row, ontology module, identity, projection, rule, graph, graph space, view, tree, revision, patch, roll-up, origin, cause relation, edge kinds (composition, dependency, communication, support).
- Each example must answer a question of a user. Do not use toy chains or unconnected nodes. Do not use internal IDs as labels.

## Evidence on Hand
- The synthetic estate demo (thirteen graphs, workload model with scenarios A to E).
- The local submission review links a trace and an ingress receipt to a receiver declaration. The real-engine test publishes the corrected rule. It reads the earlier conflict by revision and compares the published graph with a fresh CLI replay. [Walkthrough](../engine/standard/README.md) · [Integration test](tests/engine/coverage-review.test.ts)
- Two real captures exist outside the repository. Their names and ids must not be in tracked files.
- No user studies, testimonials or benchmarks against other tools exist. Do not invent them.

## Product Principles
1. Each element on the screen can be traced to engine output at a revision.
2. A view answers a question. The layout, the labels and the defaults serve that question.
3. Precision is more important than decoration. Give units, counts and states. Do not show them by color alone.
4. The same element can be recognised in the graph, the tree, the inspector and the editor.
5. Show much information where the work needs it. Each control can be reached by keyboard.

## Accessibility & Inclusion
WCAG 2.2 AA everywhere, AAA where the density of a graph tool permits (confirmed):
- AAA text contrast and target sizes in chrome and lists.
- Keyboard access to each control and each graph element.
- No meaning by color alone.
- Reduced motion is honoured.
