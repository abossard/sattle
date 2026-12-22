# Independent queue check

[Level 2] This offline check uses synthetic data. It tests the [calibration conditions](../../../phase-1/protocol.md#before-field-measurement).
It does not connect to a broker or a database. Live calibration and the field result stay `null`.

## Reproduction

[Level 2] From the repository root, run these commands.

```sh
q=research/release/evaluation/queue
python3 -B "$q/test_calibrate.py" -v
python3 -B "$q/calibrate.py" | shasum -a 256
```

[Level 2] The initial four tests passed. The output digest was `e8fb5f6187d0072317f2dc454e92e2a1e1164258c83c087598e0f714a7f21cd5`.
Run the last command without the pipe to see the result.
`offline_result` is `matched`. The complete `observed` object must equal [ledger.json](ledger.json).
The [controls](test_calibrate.py) refused 25 changes, each of 35 separate record removals and a queue count alone.
A refusal gives exit status 1 and `offline_result` equal to `refused`.

[Level 3] The [checker](calibrate.py) first reads the [observer records](witness.ndjson).
It reconstructs the results without reading the expected answers.
It then compares each value with the separate trial ledger. Neither file is an input to discovery.
The two files are test data. They do not establish the independence of live instruments.

* Each trial uses a different `customerId`. Compare the product IDs, quantities and prices in cents in the original sequence.
* A transfer key contains the producer incarnation and its ordinal number in this run.
  A delivery key also contains the link incarnation and delivery ordinal number.
  The observer supplies these connections. Record order alone cannot establish them.
* A database insertion needs a document ID, writer, order ID and initial status.
  The initial and final document lists are separate from the records of insertions.
  Times are integer nanoseconds from the start. The test ends after 300 seconds.
  This fixed test uses early events. Use the [study scorer](../README.md) for the trial deadlines.
* A `gap` identifies an affected operation from a separate record of loss. It supplies no result for that operation.
  An unmarked omission invalidates the check.

| Trial | Expected result |
| --- | --- |
| `t-01` | The broker refuses the first transfer and accepts the second. Consumer `c1` releases it. Consumer `c2` inserts `d1` and its acknowledgement fails. A further delivery to `c2` gives `d2` and successful settlement. |
| `t-02` | A different customer gets one insertion. Documents `d1` and `d3` have order ID 17. |
| `t-03` | The insertion is known. Settlement is unknown. |
| `t-04` | Settlement is known. The final list includes `d5`. The insertion and its writer are unknown. |
| `t-05` | Broker acceptance and subsequent deliveries are unknown. |
| `t-06` | The observer knows the link and release. The receiver is unknown. |

## From the witness to the scorer

[Level 2] The [calibration test](test_calibrate.py) sends all six synthetic trials through `observations` and
[`trial_roster`](../ledger.py). The converter first requires an exact match with the independent ledger. It then uses the observed events and times.
A missing commitment, settlement or disposition cannot turn into a negative answer when the remaining lines are renumbered.
This comparison applies only to the fixed calibration control. It is separate from discovery.
The test compares each stage with separate answers. A missing transfer decision prevents a conclusion about its later effects.
A gap in the insertion history leaves uniqueness unknown. For `t-06` the link and disposition identify a release before 30 s.
The earlier scorer withheld the release if the delivery time was missing. The corrected result retains the release.
The exact consumer and the time of receipt stay unknown. The six trials do not establish a live calibration.

## Limits of the unchanged sample

[Level 2] The local Git objects matched the [sample pins](../../../phase-1/sample.md#two-pins-for-one-candidate).
The ten manifest image names matched the [recorded image list](../../../phase-1/sample-images.json).
The [decoder control](../../../phase-1/sample.md#a-reproducible-collision) reproduced a shared order ID with Go 1.27.5.
No image ran. The check did not verify current registry contents.

[Level 3] The [publisher](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/order-service/plugins/messagequeue.js#L96-L105) checks the broker result.
The [consumer](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/consumer.go#L183-L201) inserts before acknowledgement.
The [order](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/orders.go#L3-L8) lacks the transfer and delivery keys.
The [manifest](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-all-in-one.yaml#L245-L275) sets one consumer replica and uses TLS for DocumentDB.
A document read cannot identify which delivery caused an insertion.

[Level 3] A separate authorized test must show that independent instruments can identify the broker decisions,
two consumer incarnations, each delivery and settlement, each database insertion and writer, and any loss.
It needs complete change history and verified clocks. Keep these records separate from Sattle.
If those connections cannot be measured with the sample unchanged, the affected result stays unknown.
See the [independent evidence requirements](../../../phase-1/experiment.md#independent-truth-ledger).

## Two possible insertion histories

[Level 2] The [fifth control](test_calibrate.py) keeps the broker records and final documents unchanged.
It exchanges the two document IDs and order IDs between the two insertion events for `t-01`.
The failed acknowledgement now follows the insertion of `d2` instead of `d1`.
The separate trial `t-02` stays the same. A final document list cannot distinguish these histories.

[Level 3] The [client](https://github.com/coders51/rabbitmq-amqp-js-client/blob/v0.2.0/src/message.ts) adds a message ID.
The [consumer](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/consumer.go#L183-L201)
passes the message body to the decoder. The stored order has no field for this message ID.
The [broker session](https://github.com/rabbitmq/rabbitmq-server/blob/v4.3.2/deps/rabbit/src/rabbit_amqp_session.erl)
can report an incoming transfer before the queue decision.
[Queue settlement](https://github.com/rabbitmq/rabbitmq-server/blob/v4.3.2/deps/rabbit/src/rabbit_classic_queue.erl)
can occur asynchronously. Verify the broker decision at the queue.
Identify each attempt by the connection, session, link and transfer within one process incarnation.
Check the writer and committed document independently. A client response or an arrival time cannot replace this evidence.
The check does not establish the runtime behavior of the pinned images.

## Local order delivery on 14 December 2026

To repeat this experiment, use the [order kit](../paused-order/README.md).

[Level 1] The local run used the [pinned images](../../../phase-1/sample-images.json) for DocumentDB, RabbitMQ, the makeline service and the order service. It used the original commands and settings on an internal Docker network. It omitted the other services, Kubernetes limits and Azure. It used a synthetic order.

| Observation | Order response | Ready messages | Unacknowledged messages | Documents |
| --- | --- | --- | --- | --- |
| Before submission | No request | 0 | 0 | 0 |
| Submit with the consumer paused | 201 | 0 | 1 | 0 |
| Resume the consumer | No new request | 0 | 0 | 1 |
| Submit the same input again | 201 | 0 | 0 | 2 |

[Level 2] The two documents had different `_id` values and the same `customerid`. Both contained `items`, `orderid` and `status`. Neither contained a delivery key. The second submission was a new request. The run did not establish redelivery.

To repeat this check, use the [two sample pins](../../../phase-1/sample.md#two-pins-for-one-candidate).

1. Start the four Linux images by digest on a new internal network. Use the service names as network aliases. Keep the sample settings private. Publish no ports.
2. Wait for RabbitMQ to finish startup. Check the health of the order service and read the pending orders at `/order/fetch`. Use an empty database and queue.
3. Pause only the makeline container. From the internal network, submit one order to the order service with a new customer key, product 1, quantity 2 and price 9.99.
4. Read the order collection directly with `mongosh`. Read the broker totals with `rabbitmqctl list_queues name messages_ready messages_unacknowledged`. Do not consume a message.
5. Resume the consumer. Read both sources again. Repeat the submission with the same body. Check the document keys and the customer count.
6. Stop and remove the test containers, their temporary volumes and their network.

[Level 2] One earlier startup failed when the broker could not read its local cookie. The repeat waited for broker startup before using the management command. All test containers and networks were removed. The local evidence is in `.work/phase-5/local-queue/repeat/result.log`.
