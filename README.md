# Sattle

**Platform evidence + static rules = live, explainable graphs for Azure workloads and GitHub Copilot.**

Sattle is a research and engineering project for Azure workloads. It tests what static rules can calculate about a workload from platform observations alone, without changes to application code or manual dependency maps.

As a workload runs, Sattle updates a connected graph space in real time, traces each fact back to its source records and marks unsupported conclusions as `Unknown`. Operators and GitHub Copilot can inspect what runs, what depends on what, what changed and where health failed, with the evidence attached to every answer.

```mermaid
flowchart LR
  AZ["Azure and cluster sources<br/>Azure Resource Graph, Azure Monitor,<br/>Azure Kubernetes Service, Hubble, Azure Event Hubs"]
  ENG["Sattle engine<br/>Static rules in GKQL<br/>Incremental calculation on changes"]
  GS["Live graph space<br/>Master graph, service links,<br/>health states and reports"]
  OUT["Operators and GitHub Copilot<br/>Canvas, lineage, patches,<br/>explicit Unknown gaps"]

  AZ -->|"platform observations"| ENG
  ENG -->|"graph patches"| GS
  GS -->|"input to next projection"| ENG
  GS -->|"verified facts and provenance"| OUT

  classDef azure fill:#0078D4,stroke:#004578,color:#ffffff
  classDef engine fill:#005A9E,stroke:#00335C,color:#ffffff
  classDef graph fill:#008272,stroke:#004B50,color:#ffffff
  classDef copilot fill:#5C2D91,stroke:#3B1C63,color:#ffffff

  class AZ azure
  class ENG engine
  class GS graph
  class OUT copilot
```

## Why Azure and GitHub Copilot need Sattle

- **Azure sources are separate.** Azure Resource Graph, Azure Monitor, Azure Kubernetes Service, Hubble and Azure Event Hubs each report one part of a workload. Sattle combines those records into one consistent graph space.
- **GitHub Copilot needs verifiable facts.** Raw logs and static diagrams are hard for a language model to verify. Sattle gives operators and GitHub Copilot a compact graph where each derived fact links to the exact source records, rule version and time window that support it.
- **Missing evidence must stay visible.** A permission does not prove database use. A forwarded network packet does not prove an application response. Pod readiness does not prove a satisfactory user outcome. Sattle keeps observations, derived facts, authored data and `Unknown` states separate.

## The core idea

Sattle turns continuous streams of platform observations into a live graph space through four properties:

- **Shared identity across sources.** Ontology rules resolve records from different Azure and cluster sources into one entity for each real item in a master graph.
- **Composable rules in GKQL.** Static projections turn the master graph into derived graphs for service dependencies, health states and live reports. The rules are typed, deterministic and stored as graphs.
- **Incremental calculation on changes.** When a pod restarts, a metric crosses a threshold or a late correction arrives, the engine recalculates only the affected elements and publishes compact patches.
- **Lineage and honest gaps.** Every element keeps forward and reverse lineage to its inputs. When a source has a gap, a record is withdrawn or a late change is pending, Sattle shows the gap and marks unsupported results `Unknown`.

![The graph space in Canvas](docs/screenshots/graph-space.png)

<a id="run-the-playground"></a>

## Getting started

You need the [.NET 11 SDK](https://dotnet.microsoft.com/download/dotnet/11.0) and Node.js 22 or newer. The local replay uses synthetic data and needs no Azure account.

Build once and start both the engine and Canvas:

```bash
dotnet build engine/src/Sattle.Cli -c Release
npm --prefix canvas install
./scripts/demo-replay.sh
```

Open [Graph space in Canvas](http://localhost:5173/#source=engine&view=space) to watch the graphs update live. Open [Data graph in Canvas](http://localhost:5173/#source=engine&view=data) and select any element to inspect its lineage.

Next steps:

- **Try rule challenges:** Solve 17 interactive projection cases in [Rattle in Sattle](engine/examples/rattle/README.md).
- **Connect an Azure cluster:** Deploy the live capture stack with `azd up` in the [Azure lab](lab/README.md).
- **Run local tests:** Run `dotnet test engine/Sattle.slnx` and `npm --prefix canvas test`.

## Where to go next

| Area | What it covers |
| --- | --- |
| [Charter](CHARTER.md) | The research question, scientific tests and four project pillars. |
| [White paper](paper/README.md) | The formal model for identity, change algebra, projections and telemetry. |
| [Engine](engine/README.md) | The .NET 11 incremental graph engine, GKQL language and CLI. |
| [Canvas](canvas/README.md) | The web interface for graphs, lineage, health trees and the projection editor. |
| [Azure lab](lab/README.md) | Generic Azure deployment, collectors and live Azure Event Hubs streaming. |
| [Status](STATUS.md) and [Evidence](EVIDENCE.md) | Current phase, verified checks, scale measurements and known limits. |
| [Glossary](GLOSSARY.md) | Definitions for all Sattle technical terms. |
