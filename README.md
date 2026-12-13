# Sattle

**What can an Azure observation tell you about a user request?**

[1] A synthetic observation in a local test showed a connection between two controllers. Sattle showed the transport link in Canvas. Select the link to see the rule and its sources. Withdraw the observation and the link disappears. The receiver, user outcome, latency and quality remain unknown. [Repeat the demonstration](lab/discovery/deploy/README.md#offline-check).

[1] A [recorded Azure measurement](research/phase-3/expected.md) gives a different answer. Two readings totalled 2,401,268 nanocores. The mean of 1,200,634 exceeded a test threshold of 1,200,000. Canvas showed Unhealthy for the measurement. Changing the threshold changed that result. The source gives no evidence of a failed request.

[3] Static rules can establish facts within these limits. [Two clients can have the same platform history](research/phase-1/pairs.md) and different outcomes. The usefulness of one generic deployment on an unfamiliar workload still needs a field test.

## Start here

| Goal | Start | What to check |
| --- | --- | --- |
| Understand the claim | [One minute of processor use](research/phase-3/README.md) | Which values came from Azure, a rule or a person? |
| Check the research | [White paper](paper/README.md) and [evidence](EVIDENCE.md#implementation) | Which claims have proofs, tests or counterexamples? |
| Try the product | [Canvas](canvas/README.md) and [Rattle in Sattle](engine/examples/rattle/README.md) | Does your projection still work after the input changes? |
| Test discovery | [Independent demonstration](lab/discovery/README.md) and [study](research/phase-1/protocol.md) | Can the available data identify the actual receiver? |

## Run the playground

[2] Use the .NET 11 SDK, Node 26 and Python 3.13 or later. Start at the repository root. These commands use public or synthetic data. No Azure access is necessary.

```sh
dotnet build engine/src/Sattle.Cli -c Release
npm --prefix canvas ci
./scripts/demo-replay.sh
```

[1] Open [Canvas](http://localhost:5173/#source=engine&view=data). Wait for `4/4 replay finished`.
Select **Elements**, then **serviceTree**. In **List**, select **Edges**.
Select the **DependsOn** relationship from web to api. Check the 36 flows and the rate of 0.600 per second.
Under **Derived from**, select **master Calls 1**. The graph changes to **master**. The selected relationship and its properties change. The logical time stays at 10:26 UTC.
Select **readiness** for a policy result. Select **Projection editor**, **acme.svc: serviceDeps** and **GKQL** to inspect the rule. Stop the local processes with Control+C.

[2] To compare policies on the same synthetic measurements, use these commands.

```sh
./scripts/tutorial.sh prepare
./scripts/tutorial.sh verify
./scripts/tutorial.sh compare-health 4
python3 -B scripts/kiln-guide.py compare
```

[2] The tutorial compares two and four high readings. Look for Degraded and Healthy at the same cut. The kiln changes to Hot after two or four windows. Compare the time of the change even when the final state is the same. See the [release checks](research/release/README.md) for the recorded measurement, browser, editor, recovery and scale tests.

## What the graph shows

[3] The [collector](lab/collector/README.md) converts native observations into keyed records. The [engine](engine/README.md) applies rules to maintain graphs. A projection can use the output of another projection. Each patch identifies its graph, previous revision and changed elements. A [cut](engine/PROTOCOL.md#evidence-in-engine-02) also identifies changes to evidence that produced no patch.

[3] Distinguish an observation, a calculation, an inference, an authored rule and an unknown result. A forwarded connection can support a transport claim. To establish receipt, look for matching evidence at the receiver. To establish a user result, check the client. The [claim table](research/phase-1/claims.md#claim-table) gives the evidence required for each answer.

## Architecture review dashboard

[3] The [dashboard](architecture-review/README.md) reads a stored review. Project decisions are in [Git](DECISIONS.md). The [issue archive](archive/github/README.md) preserves the original discussions. See [the charter](CHARTER.md), [checklist](PLAN.md#implementation-checklist) and [current status](STATUS.md) for scope and open checks.

[3] The [previous guide](https://github.com/abossard/sattle/blob/28833115d5eb27fa849842e956d37daa88b34127/README.md) and [recordings](docs/learn/README.md) describe earlier releases. Use the [version map](research/release/README.md#version-map) to reproduce them. See the [license](LICENSE).
