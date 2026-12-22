# Sattle glossary

Use these terms in new Sattle text. Use [ASD-STE100](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf) for the other words. The words for the animals of the 3D pond are in the [help of the pond](canvas/examples/rattle/pond/glossary.ts).

**Example.** The label in a fuse box says "Baby room". The plan says "Fuse 2". Each note is a record, and each name is a key. You switch "Baby room" off, and the freezer on Fuse 2 stops. This test is the evidence for a merge of the two names. If the test was wrong, a withdrawal splits the two names again.

- [Graphs](#graphs)
- [Identity](#identity)
- [Support](#support)
- [Change](#change)
- [Exactness](#exactness)
- [Time](#time)
- [Limits](#limits)
- [Rules and the language](#rules-and-the-language)
- [Operation](#operation)
- [Health, queues and studies](#health-queues-and-studies)

## Graphs

| Term | Definition |
| --- | --- |
| Sattle | Software that reads records and uses rules to calculate graphs. Each result keeps a connection to its records. |
| Engine | The part of Sattle that calculates the graphs and their changes. |
| Item | A person, an animal, an object or a part of a system that a record describes. |
| Source | The system that supplies records to Sattle. |
| Record | A set of fields for one item or one event. |
| Estate | All systems that one group operates. The synthetic estate is an invented one for the tests. |
| Field | A part of a record. It has a name and a type of value. |
| Row | A sequence of values that the engine uses as one input or one result. |
| Graph | A set of nodes and links with their properties. |
| Node | A representation of one item in a graph. The program also uses the name *entity*. In the editor, a node is one operation. |
| Link | A connection from one node to a different node or to itself. The program uses the names *relationship* and *edge*. |
| Element | One node or one link. |
| Property | A value with a name on a node or a link. |
| Path | A sequence of links from one item to a different item. |
| State | The values and conditions of an item at a specified point. |
| Graph space | A set of graphs, their sources and the rules that connect them. |
| Master graph | The graph that the engine calculates directly from the rows of the sources. |
| Derived graph | A graph that the engine calculates from other graphs. |

## Identity

| Term | Definition |
| --- | --- |
| Identity | The information that identifies one item in a specified scope. |
| Scope | The items, the sources or the operations to which a rule or a name applies. |
| Key | One or more fields that together identify an item. |
| Record key | A key that identifies a record in one source. A correction can keep the same key. |
| Identifier (ID) | A value that identifies an item in a specified scope. |
| Identity domain | A set of keys with the same rules for identification. |
| Merge | A change that puts two groups of keys together because they identify one item. |
| Split | A change that divides one group of keys into two or more groups. |
| Incarnation | One instance of an item, from its start to its end. A replacement is a different incarnation. |
| UID | The identifier that Kubernetes gives one object for its life in a cluster. |

## Support

| Term | Definition |
| --- | --- |
| Evidence | Data that help a person make a decision about a claim. |
| Support | The records, the rules and the conditions that are sufficient for a result. |
| Weight | The number of times that a row occurs, or the change to that number. An arrival has the weight 1. A withdrawal has the weight −1. |
| Withdrawal | An input that removes an earlier input. The result can stay the same. |
| Correction | A change to earlier data or to an earlier result. |
| Retraction | The removal of a result that the engine gave before. |
| Expiry | The end of the time interval in which a value applies. |
| Duplicate | A copy of a record with the same key, version and data. |
| Conflict | Two or more values for one item that cannot all be correct. |
| Lineage | The connections between a result and its inputs and rules. Forward lineage goes from a result to its inputs. Reverse lineage goes from an input to its results. |
| Property source | The input that supplies the value of a property. |

## Change

| Term | Definition |
| --- | --- |
| Batch | A group of rows that the engine uses in one step. |
| Delta (Δ) | The new collection minus the old collection. |
| Incremental calculation | A calculation that uses the earlier state and the changes to the inputs. |
| Recalculation | A new calculation from all inputs that apply. |
| Join | A calculation that makes one result for each pair of rows with the same key. |
| Least solution | The smallest values that agree with all the equations of a rule. |
| Edit | A change to one element, with its state before and after the change. |
| Patch | A set of edits from one revision of a graph to a later revision. |
| Revision | A number that identifies one state in the history of a graph. |
| Snapshot | A copy of the state at a specified point. |
| Digest | A value that software calculates from data. A different digest shows that the data are different. |
| State digest | A digest of the graphs in a graph space at a cut. It can omit the coverage. |

## Exactness

| Term | Definition |
| --- | --- |
| Reference evaluator | A second program that calculates the expected graph. It uses some of the same code as the engine. |
| Test oracle | A source of the expected result that does not use the calculation under test. |
| Control test | A test that changes one condition to find its effect on the result. |
| Counterexample | An example that shows that a general claim is not correct. |
| Conformance | Agreement with specified rules. |
| Replay | A calculation that uses a recorded sequence of inputs again. |

## Time

| Term | Definition |
| --- | --- |
| Event time | The time that the source gives for the event. |
| Arrival time | The time at which a record becomes part of the input. |
| Capture time | The time that the collector writes on the envelope. |
| Logical time | The time that the engine uses for its calculations. |
| Clock advance | An input that increases the logical time. |
| Cut | A point in the history of the inputs. It identifies the available evidence and the logical time. |
| Window | A time interval for a calculation. It includes its start and does not include its end. |
| Window close | The calculation that completes a window when the logical time reaches its end. A late row can change the result again. |
| Lateness | The permitted interval between the event time and the arrival time. |
| Late row | A row that arrives after its event time plus its lateness. |
| Frontier | The logical time after the last clock advance. It does not show that all records arrived. |
| Cutoff | A limit in the core paper. A calculation keeps the windows after the cutoff in memory. The engine does not have it. |
| Drain | A store in the core paper for the windows before the cutoff. A late row can get its window back from there. The engine does not have it. |
| History | The sequence of inputs or changes up to a specified point. |

## Limits

| Term | Definition |
| --- | --- |
| Unknown | A result that shows that the evidence is not sufficient for a decision. |
| World | One possible state of all items and events. It includes the parts that no record shows. |
| Observation | Information that a source gives about an item or an event. |
| Claim | A statement about an item and a time interval. You can use evidence to examine it. |
| Gap | An interval or a part of a sequence without evidence. |
| Loss marker | A record that identifies a possible or known loss of data. |
| Coverage | Information about which observations a source supplies for a scope and an interval. |
| Partial window | A window with a possible gap in its evidence. |
| Heartbeat | A record that shows that a source is active. It does not show that no record is missing. |
| Forwarding | The transmission of network data from one point to the next. It does not show that the last endpoint received the data. |
| Transport observation | A record of network traffic. It does not show that the application received a request. |
| User outcome | The result that the user gets. A client can receive a response before the user sees the result. |

## Rules and the language

| Term | Definition |
| --- | --- |
| Rule | An instruction that tells the engine how to get a result from input data. |
| Projection | A set of rules that makes one graph from its inputs. |
| GKQL | The language for the projections of Sattle. |
| GKQL module | A set of GKQL definitions with a name and a version. |
| Ontology | The types, properties and links that a graph can have. |
| Kernel | The part of Sattle that specifies the types and operations of all definitions. |
| Verb | The name of an operation in GKQL. |
| Operator | One calculation in a projection. One verb can use more than one operator. |
| Wire | A connection that sends rows from one operation to the next. |
| Port | The input or output connection of an operation. |
| Expression | A rule for one value. A column name, a fixed value and a function call are examples. |
| Function | A calculation that gives one value from its arguments. In GKQL, `fn` gives its name. |
| Parameter | A value that a person can set without a change to the program. |
| Aggregate | A value that the engine calculates from a group of values. A sum is an example. |
| Series | The values of one property in consecutive windows. |
| Fold | A calculation that uses the state of the previous window and the values of the next window. |
| Traversal | A procedure that follows links from one item to other items. |
| Fixpoint | A calculation that repeats a rule until the result stays the same. |
| Creation rule | A rule that can make an element. |
| Extension rule | A rule that adds properties to an element. It cannot make the element. |
| Lifted link | A link between two groups that a rule calculates from links between their members. |
| Draft | A copy of the definitions that a person can change and check before publication. |
| Preview | The calculation of a draft. The live graph does not change. |
| Step debugger | A tool that shows the input and the output of each operation in a draft. |
| Breakpoint | A mark on an operation at which the step debugger stops. |
| Plugin | A set of declarations that adds an operation or a control to the editor. |
| GQL | Graph Query Language. A separate [lab](lab/README.md) uses it for a comparison with GKQL. |

## Operation

| Term | Definition |
| --- | --- |
| Site | The public pages of Sattle: the paper, the workspace, the games, the check and the plan. |
| Canvas | The part of Sattle that shows graphs and lets a person examine and change the rules. |
| Inspector | The part of Canvas that shows the properties, the changes and the lineage of an element. |
| Meter | The name, the unit, the scale and the range with which Canvas shows a measurement. |
| Host | The software that operates a graph space and sends its results to other programs. |
| Collector | Software that gets data from a source and writes envelopes. |
| Poll | One operation in which a collector requests data from a source. |
| Poll overlap | A time interval before the last position. The collector examines it again in the next poll. |
| Envelope | A record that contains source data and information about its delivery. |
| Adapter | Software that changes an envelope into rows for the engine. |
| Receipt | Evidence that a part of the system received a record. |
| Receipt group | All the changes that one receipt supplies. |
| Capture | A set of envelopes that a collector keeps for a check or a replay. |
| Journal | The sequence of inputs that the host keeps for a restart. |
| Seal | A copy of the internal state of a graph space at one position in the journal. |
| Checkpoint | A stored point from which work can continue, or a recorded time for a comparison. |
| Publication | The step that makes a result available to other programs. |
| Percentile | A value at a specified percentage position in an ordered set of measurements. |

## Health, queues and studies

| Term | Definition |
| --- | --- |
| Workload | The applications and resources that do a specified task. |
| Health state | The result of a health policy for an item and a time interval. |
| Health policy | A rule that uses observations to show if the condition of an item is satisfactory. |
| Signal | A value that shows a condition. It can be an input or a result. |
| Threshold | A value with which a rule compares a measurement. |
| Transition | A record of the first state or of a change of state. |
| Nanocore | A unit of processor use. One billion nanocores are one full processor core. |
| Pod | The smallest part that Kubernetes starts. It contains one or more programs. |
| Hubble | A program that records the network traffic between pods. |
| Investigator | A person or an AI model that answers the questions of a study. |
| Queue | A part of a system that keeps messages for a later delivery. |
| Broker | Software that receives messages from producers and sends them to consumers. |
| Producer | Software that sends messages to a queue or a stream. |
| Consumer | Software that receives messages from a queue or a stream. |
| Settlement | The decision of a broker about the result of a delivery. |
| Calibration | A comparison of an instrument with an independent reference. |
| Observer | The software that collects evidence and makes the graphs under test. |
| Trial | One operation in a test. |
| Campaign | One run of the nine registered conditions on a separate cluster and day. |
| Roster | The complete list of items that a test must include. |
| Scorer | A program that compares answers with independent results. |
| Abstention | A result that gives no definite answer for an item. |
| Quality | The fraction of trials with a satisfactory result. Include all trials in the total. |

### Quality example

A test has 10 trials. There are 8 satisfactory results. One result is not satisfactory. One result is unknown.

The minimum possible quality is 8/10. The maximum possible quality is 9/10. If there are no trials, quality is unknown.
