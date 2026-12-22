# Is the order in the database?

You buy something in a small shop. The shop answers `201 Created`. Is your order in the database? Choose Yes, No or Unknown before you continue.

The shop puts each order in a queue. A consumer takes the order from the queue and writes it to the database.
This experiment pauses the consumer, sends an order and reads four numbers. Then the consumer runs again, and the script sends the same input a second time.

## Check the recorded numbers

You need Python 3 and the .NET 11 SDK. You do not need Docker. Run these commands from the repository root.

```sh
dotnet build engine/src/Sattle.Cli -c Release
cd research/release/evaluation/paused-order
python3 -B check.py recordings/2026-12-14-transcribed
```

The recording is a copy of the four rows in the [table of 14 December 2026](../queue/README.md#local-order-delivery-on-14-december-2026). Its times show only the sequence.

## Do the experiment

Start Docker. Then run this command in the same folder. The first run downloads four public images.

```sh
python3 -B run.py --repeat 3
```

The script does three trials with a paused consumer and three with a running consumer. A fixed seed sets the random sequence, and the wait is 5 seconds in both cases.
The last line gives the command that compares the graph with your records.

The script removes its containers and its network at the end. It also does this after a fault, after Ctrl+C, or when you close the terminal.
If Docker cannot remove them, the script shows a command for you to run. The images stay.

## Expected numbers

The three numbers in a cell are the messages that wait, the messages without a receipt, and the documents. A message without a receipt is still in the queue.

| Moment | The shop answers | Consumer paused | Order in the database? | Consumer running | Order in the database? |
| --- | --- | --- | --- | --- | --- |
| Before | No request | 0, 0, 0 | No order yet | 0, 0, 0 | No order yet |
| Order sent | 201 | 0, 1, **0** | **No** | 0, 0, 1 | Yes |
| Consumer runs | No request | 0, 0, 1 | Yes | 0, 0, 1 | Yes |
| Same input again | 201 | 0, 0, 2 | Yes, both orders | 0, 0, 2 | Yes, both orders |

The numbers for the paused consumer come from the run of 14 December. The numbers for the running consumer are a prediction. The [evidence index](../../../../EVIDENCE.md#phase-5-decision) gives the level of each result.

## How the graph answers

- **No:** the database has no document for this customer.
- **Yes:** the database has a document for each order, and the queue is empty.
- **Unknown:** one of the four readings is absent. The answer is also Unknown if the database has a document, but the queue is not empty or a document is missing.

The [rules](definitions/pausedOrder.shop.gkql.json) connect an order to the queue if the shop answers 201. They connect it to the database if the result is Yes.
[check.py](check.py) calculates the same facts without GKQL and compares them with the graph at each moment.

## Limits

- The new script did not run with real containers yet. Its [tests](test_paused_order.py) use a [program](fake_docker.py) that gives the answers of Docker.
- The run of 14 December used an older script, the same four images and a different client. It had one trial.
- A document has no order number. If the consumer loses one order and stores the other order twice, the graph gives an incorrect Yes.
- The consumer can store the first order before it sends the receipt. Then the answer is Unknown, although the numbers permit only Yes.
- The client runs in the container of the order service.
- The images are for AMD64 processors. A computer with an ARM processor must emulate them.
- The [compose file](compose.yaml) uses the names and passwords that the public sample publishes. Use them only for this experiment.
