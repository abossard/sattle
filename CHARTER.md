# The difficult test: an Azure workload

**Can we discover how an Azure workload operates, and how well it operates, from the records of the platform? We use static rules only.**

Sattle is a general method. Azure is the difficult test of this method. We want this result:

- A person deploys Sattle one time into an Azure environment that exists.
- Sattle finds the available sources. It shows a graph of the resources, the dependencies, the health and the latency.
- The applications do not change. Nobody draws the connections or writes rules for this workload.
- The person can see the reason for each result, and what changes when a record or a rule changes.

This result is a hypothesis. If it fails, we state which conclusions stay possible and which information is missing.

## The question behind each conclusion

Can two different workloads give the same records while the correct answers are different? If they can, no rule over these records is always correct.

| The records show | The records do not answer |
| --- | --- |
| An identity has permission to use a database. | Did it use the database in this interval? |
| Hubble observed a forwarded connection. | Did the application respond? |
| A producer and a consumer use the same queue. | Did this consumer process this message? |
| A pod is ready. | Does the service give correct results to its users? |
| No more records arrive. | Did the traffic stop, or did the collection fail? |
| A network round trip has a measured time. | How long did the user wait? |

A total of many events cannot show the path of one request.

The [registered protocol](research/phase-1/protocol.md) gives the conditions, the scores and the limits of the field study. The study is [blocked](EVIDENCE.md#phase-5-decision) at this time.

**The test succeeds if an independent operator discovers something useful about an unfamiliar workload. The operator must also see why Sattle shows it, and what the records cannot show.**
