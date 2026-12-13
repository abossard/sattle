# Sattle glossary

Use these terms for new Sattle text. Use [ASD-STE100](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf) for the other words.

The [paper glossary](paper/glossary.md) includes terms for previous versions of Sattle.

## Example

A collector receives data about a pod. The pod has the name `p` and the UID `u`. The next list has a pod with the same name and the UID `v`.

The two UIDs identify different pods. The list gives no information about service operation between the two observations.

See the [pod replacement test](research/phase-2/replacement.md).

## Contents

* [Software and data](#software-and-data)
* [Sattle and the workload](#sattle-and-the-workload)
* [Identity](#identity)
* [From the source to the graph](#from-the-source-to-the-graph)
* [Time and evidence](#time-and-evidence)
* [Publication and recovery](#publication-and-recovery)
* [Project work](#project-work)

## Software and data

| Term | Definition |
| --- | --- |
| Computer | A device that uses instructions to do operations on data. |
| Calculation | A procedure that uses input values to get a result. |
| Software | The instructions and data that control a computer. |
| Computer program | A sequence of instructions for a computer. |
| Text | A sequence of letters, numbers and other symbols. |
| Format | The specified structure of data. |
| Version | A specified copy of data or software at a point in its history. |
| API | A set of operations that one computer program makes available to other computer programs. |
| API group | A group of related resource types in the Kubernetes API. |
| CLI | A part of a computer program that receives text commands. |
| HTTP | The rules for requests and responses between a web client and a server. |
| Byte | A group of 8 bits. A bit has the value 0 or 1. |
| Integer | A number without a fractional part. The numbers −1, 0 and 1 are integers. |
| String | A sequence of characters. A string of digits can be an ID. |
| Metadata | Data that give information about other data. |
| Default | The value that software uses if you do not supply a value. |
| Source file | A file that contains source code or a definition. |
| Reference evaluator | A second program that calculates the expected graph. It can use some of the same code as the engine. |
| Parameter | An input that sets a condition for an operation. |
| Network address | A value that identifies a location on a network. |
| Clock | A device or software that supplies time values. |
| Model | A description of a system and the rules for its operation. |
| Language model | Software that uses text as input and makes new text. |
| Git | Software that keeps the history of files. |
| Git index | The set of files and file versions that Git will use for the next commit. |
| Terminal | A program that lets a user enter commands and see the results. |
| GitHub | A service that keeps Git repositories. |
| GitHub Copilot | Software that uses a language model to help with software development and inspection. |

## Sattle and the workload

| Term | Definition |
| --- | --- |
| Sattle | Software that uses observations and rules to make graphs of a workload. |
| Platform observation | An observation that the cloud platform or a service of that platform supplies. |
| Workload | The applications and resources that do a specified task. |
| Application | Software that does a task for a user or for other software. |
| Service | A part of a workload that supplies a specified function to other parts or to a user. |
| Resource | An item that a system supplies or controls. A database is an example. |
| Database | A set of data that software keeps for subsequent use. |
| Cloud platform | A system that supplies resources through a network. |
| Azure | The cloud platform from Microsoft. |
| Deployment | An installation of software and its configuration in a specified system. |
| Configuration | The values that control the operation of software. |
| Network | A system that connects devices for the transmission of data. |
| Network traffic | Data that devices send or receive through a network. |
| Client | Software that sends a request. |
| Server | Software that receives a request and can send a response. |
| Request | A message to a service to do a specified task. |
| Response | A message that gives the result of a request. |
| Message | Data that one part of a system sends to a different part. |
| Queue | A part of a system that keeps messages for subsequent delivery. |
| Producer | Software that supplies messages to a queue or a stream. |
| Consumer | Software that receives messages from a queue or a stream. |
| Broker | Software that receives messages from producers and supplies them to consumers. |
| Permission | Authority to do a specified operation on a resource. Permission is not evidence of that operation. |
| Dependency | A connection between two items. For correct operation, one item must get a specified function from the other item. |
| Network flow | Network traffic between two endpoints at an observation point. |
| Endpoint | One end of a connection. A network address can identify an endpoint for a specified time. |
| Observation point | The location at which a source measures an event. |
| Forwarding | Transmission of network data from one point to the next. This step does not show that the last endpoint received the data. |
| Hubble | Software that supplies observations of network traffic. |
| Service call | A request from one service to a different service. |
| Transport observation | A source record of network traffic. This record does not show that the application received a request. |
| Health state | The result of a health policy for a specified item and time interval. |
| Health policy | A rule that uses observations to show if the condition of an item is satisfactory. |
| Policy start | The time from which a policy can be applicable. |
| Policy conflict | Different policies for the same key at the last applicable policy start. |
| Policy state | The values that a fold keeps for the next window. |
| Transition | A record of an initial state or a change of state. |
| Heartbeat | A record that shows activity of a source. A heartbeat cannot show full coverage without other evidence. |
| Fill value | A value that a rule supplies for a missing observation in specified conditions. |
| Threshold | A value that a rule compares with a measurement or a calculation result. |
| Signal | A value that shows a condition. A signal can be an input or a result. |
| Latency | The time between two specified events. Identify the two events. |
| Quality | The fraction of trials with a satisfactory result for the specified objective. Include all specified trials in the total. |
| Objective | The specified condition for a satisfactory result. |
| Trial | One operation in a test. |
| User outcome | The result that the user gets. A client can receive a response before the user sees the result. |

### Quality example

A test has 10 trials. There are 8 satisfactory results. One result is not satisfactory. One result is unknown.

The minimum possible quality is 8/10. The maximum possible quality is 9/10. If there are no trials, quality is unknown.

## Identity

| Term | Definition |
| --- | --- |
| Identity | The information that identifies one item in a specified scope. |
| Identifier (ID) | A value that identifies an item in a specified scope. |
| Scope | The items, sources or operations for a specified rule or observation. |
| Instance | One specified copy of an item in operation. |
| Incarnation | One instance from the start to the end of its life. A replacement has a new identity. |
| Name slot | A name in a specified scope. Different incarnations can have this name at different times. |
| Binding | A connection between two identifiers or between a source and a port. Give the applicable time interval. |
| Key | One or more fields that together identify an item. |
| Field | A part of a record that has a name and a specified type of value. |
| Identity key | The key that a rule uses to identify one entity. |
| Identity merge | A change that puts two groups of identifiers in one group for the same entity. |
| Identity split | A change that divides one group of identifiers into two or more groups. |
| Kubernetes | Software that controls applications in a cluster. |
| Cluster | A group of computers that operate as one system. |
| Namespace | A part of a cluster that gives a scope for names. |
| Pod | A Kubernetes unit that contains one or more containers. |
| Container | An isolated environment for an application or part of an application. |
| UID | The identifier that Kubernetes gives one object for its life in a cluster. |
| Controller | Software that changes objects to get a specified state. |
| Readiness | A Kubernetes condition that shows if a pod can accept traffic. This condition does not show the user outcome. |
| Watch | A Kubernetes stream of changes to objects. |
| Relist | A new list of objects after an initial list or a watch. |
| Version sequence | The sequence of changes that a source identifies for one item. |
| Transitive order | An order in which A before B and B before C also puts A before C. |
| Total order | A rule that gives the sequence of each pair of different versions in a set. |
| Partial order | A rule that can leave the sequence of some pairs of versions unknown. |
| Maximal version | A version that has no known subsequent version in the specified set. A set can have more than one maximal version. |
| Resource version | A Kubernetes value that identifies a version of an object or a list. |

## From the source to the graph

| Term | Definition |
| --- | --- |
| Source | The system that supplies data to Sattle. |
| Event | An occurrence at a specified time. |
| Observation | Information that a source gives about an item or an event. |
| Record | A set of fields for one item or event. |
| Native record | A record in the format of the source. |
| Receipt | Evidence that a specified part of the system received a record. |
| Capture | A set of records that a collector keeps for checks or replay. |
| Collector | Software that gets data from one or more sources. |
| Payload | The part of an envelope that contains the data or control input for the receiver. |
| Envelope | A record that contains source data and information about its delivery. |
| Receipt group | All the changes that one receipt supplies. A receipt group can contain more than one envelope after conversion. |
| Receipt group ID | An identifier that connects all the changes of one receipt. |
| Delivery key | A key that identifies a delivery in a specified stream. |
| Stream | A sequence of data items. |
| Partition | A part of a stream with a specified sequence of deliveries. |
| Duplicate | A copy of a record with the same key, version and data. |
| Conflict | Two or more values for one item that cannot all be correct for the same specified conditions. |
| Adapter | Software that changes an envelope into rows or control data for the engine. |
| Admission | The decision to accept a record or a row as input. |
| Rejection | A decision not to accept an input. An incorrect field type can cause a rejection. |
| Row | A sequence of fields that the engine uses as one input or result. |
| Batch | A group of rows that the engine uses in one step. The parameter `--chunk` sets a threshold. One envelope can increase the number of rows above this threshold. |
| Engine | The part of Sattle that uses rules to calculate graphs and their changes. |
| Graph space | A set of graphs, their sources and the rules that connect them. |
| Graph | A set of entities and relationships with their properties. |
| Element | One entity or one relationship in a graph. |
| Entity | Data that identify one item and give its properties. A pod is an example of this item. |
| Relationship | A connection from a source entity ID to a target entity ID. One or more of the entities can be missing. |
| Edge | A relationship in a graph. Canvas can show an edge as a line. |
| Property | A value with a name on an entity or a relationship. |
| Fact | An element ID and its state in a graph. A fact can be the result of a rule. |
| State | The values and conditions of an item at a specified point. |
| Ontology | The set of permitted types, properties and relationships in a graph. |
| Master graph | The graph that the engine calculates directly from source rows for the graph space. |
| Input graph | A graph that supplies data to a projection. |
| Derived graph | A graph that a projection calculates from other graphs. |
| Rule | An instruction that tells the engine how to get a result from input data. |
| Static rule | A rule that the investigator sets before the test. The rule stays the same during the test. |
| Projection | A calculation that uses rules to make a graph from inputs. |
| Kernel | The part of Sattle that specifies the types and operations for graph definitions. |
| Inspector | The part of Canvas that shows the properties, changes and lineage of a selected element. |
| State digest | A digest of specified data in the graph space at a cut. The digest can exclude coverage information. |
| GKQL module | A set of GKQL definitions with a name and a version. |
| Row weight | An integer that gives the number of occurrences of a row or the change to that number. A negative change removes occurrences. |
| Partial window | A window for which a loss marker identifies a possible gap in the evidence. |
| GKQL | The language for Sattle projection definitions. |
| Operator | One calculation in a projection. A join is an example. |
| Port | The input or output connection of an operator or a projection. |
| Join | A calculation that makes one result for each pair of rows that agree on the specified keys. |
| Aggregate | A value that the engine calculates from a group of values. A sum is an example. |
| Fold | A calculation that uses the state from the previous window and the observations in the next window. |
| Series | A sequence of values for one property at different times. |
| Traversal | A procedure that follows relationships from one entity to other entities. |
| Lifted relationship | A relationship between groups that a rule calculates from relationships between their members. |

## Time and evidence

| Term | Definition |
| --- | --- |
| Clock advance | An input that increases the logical time. |
| Event time | The time that the source gives for the event. |
| Capture time | The time on the envelope. Identify the clock that supplied this time. |
| Logical time | The time that the engine uses for its calculations. |
| Arrival time | The logical time at which a row becomes part of the input. |
| Frontier | The logical time at the last clock advance. The frontier does not give evidence of full coverage. |
| Window | A time interval for a calculation. It includes its start time. It does not include its end time. |
| Lateness | The permitted interval between event time and arrival time for a row. |
| Late row | A row with an arrival time after the event time plus the specified lateness. |
| Cut | A specified point in an input history. It identifies the available evidence and the logical time. |
| Common cut | A cut at which two calculations have the same specified inputs and logical time. |
| History | The sequence of inputs or changes up to a specified point. |
| Coverage | Information about the observations that a source supplies at a cut. Give the observation type, scope and interval. |
| Gap | An interval or part of a sequence for which evidence is missing. |
| Loss marker | A record that identifies possible or known loss of data. |
| Evidence | Data that help a person make a decision about a claim. |
| Claim | A description of a condition for a specified item and interval. You can use evidence to examine the description. |
| Support | The records, rules and conditions that give sufficient evidence for a specified claim. |
| Property source | The input that supplies a value for a property. |
| Extension rule | A rule that can add properties to an element. It cannot make the element without a creation rule. |
| Creation rule | A rule that can make an element. |
| Reference | An ID that an element uses to identify a different item. The item can be missing from the graph. |
| Forward lineage | The connections from a result to the inputs that gave that result. |
| Reverse lineage | The connections from an input to the results that use it. |
| Lineage | The connections from a result to the inputs and rules that gave that result. |
| Provenance | Information about the source, version and changes of data. |
| Unknown | A result that shows that the evidence is not sufficient for a decision. |
| Withdrawal | An input that tells the engine to remove a previous input. The result can stay the same. |
| Retraction | The removal of a result that the engine gave before. |
| Correction | A change to previous data or to a previous result. |
| Expiry | The end of the time interval for which a value is applicable. |
| Incremental calculation | A calculation that uses the previous state and the changes to the inputs. |
| Recalculation | A new calculation from all applicable inputs at a specified cut. |

## Publication and recovery

| Term | Definition |
| --- | --- |
| Publication | The step that makes a result available to a consumer. |
| Host | The software that operates a graph space and supplies results to consumers. |
| Revision | A number that identifies a state in the history of one graph. |
| Snapshot | A copy of the state at a specified point. |
| Edit | A change to one graph element, with its state before and after the change. |
| Patch | A set of edits for a specified graph, initial revision and last revision. |
| Delta | The change in the number of occurrences of each item. A negative value removes occurrences. |
| Digest | A value that software calculates from specified data. Two different inputs can have the same digest. |
| Journal | A sequence of inputs and control data that the host keeps for recovery. |
| Journal position | The number of entries in the journal at a specified point. |
| Seal data | The part of a seal that contains the internal state for recovery. |
| Seal metadata | The part of a seal that gives information about the seal data and the journal position. |
| Seal | A copy of the internal state of a graph space at a specified journal position. |
| Checkpoint | A point in a procedure where you keep data to start again. Identify the work that can continue. |
| Replay | A calculation that uses a recorded sequence of inputs again. |
| Recovery | The procedure to get the correct state again after an interruption. |
| Canvas | The part of Sattle that shows graphs and lets a user examine rules and results. |
| Page | One part of a result that a client can get in one request. |
| Cursor | A value that tells a server where to start the next page. |
| Context window | The maximum quantity of data that a language model can use at one time. |
| Token | One unit of input or output for a language model. |

## Project work

| Term | Definition |
| --- | --- |
| ASD-STE100 | The standard for Simplified Technical English. |
| Project | A set of related tasks with a specified objective. |
| Investigation | Work to find the cause of a problem or to examine a claim. |
| Definition | Text that tells you how to use a term. For a projection, the definition gives the rules for a calculation. |
| Technical term | A word or group of words for one specified technical item or operation. |
| Glossary | The list of technical terms and their definitions. |
| Research | Work to find an answer to a specified question with tests or proof. |
| Phase | A part of the project that has a specified result and checks. |
| Principal investigator | The person or agent that controls the investigation and examines the evidence. |
| Coordinator | The person or agent that gives tasks to other agents and keeps the project records. |
| Agent | Software that receives instructions and does a task. |
| Reviewer | A person or agent that examines the work of other persons or agents. |
| Independent review | An inspection by a reviewer who did not do the work. |
| Review | An inspection of work and its results. |
| Source reference | A file path, line number or link that identifies the evidence for a claim. |
| Control test | A test that changes one condition to find its effect on the result. |
| Test script | A file of instructions for a computer to do a test. |
| Test run | One execution of a test with a specified configuration. |
| Review item | A problem that a reviewer identifies for an investigation. |
| Audit | An inspection of the evidence and the checks for a specified result. |
| Test case | The inputs, conditions and expected result for one test. |
| Expected result | The result that the specified rules and inputs must give. |
| Test oracle | A source of the expected result. It does not use the calculation that you examine. |
| Counterexample | An example that shows that a general claim is incorrect. |
| Proof | A sequence of logical steps that shows why a claim is correct for specified conditions. |
| Acceptance test | A test that shows if a result agrees with the specified conditions. |
| Checklist | A list of tasks and the checks for each task. |
| Prompt | The instructions that a user gives an agent. |
| Launch prompt | A prompt that gives an agent authority to start a specified phase. |
| Repository | The files of a project and their history in Git. |
| Commit | A set of changes that Git records together. |
| Git push | The operation that sends local commits to a repository on a different computer. |
| GitHub issue | A record of a problem or task on GitHub. Sattle keeps the previous issues in an archive. |
| GitHub archive | The copy of previous issues and related evidence in the Sattle repository. |
| Product design | The specification of the parts of Sattle and their operation. |
| Commit ID | The identifier of a commit. |
| Branch | A name in Git that identifies a commit. The commit can change when you add work to the branch. |
| Working tree | The files of a repository that a user or agent can change. |
| Clean checkout | A copy of a specified commit without other changes. |
| File path | The location and name of a file. |
| File | A set of data with a name in a computer. |
| Command | An instruction to a computer program. |
| Fault | An incorrect condition in the operation of the software. |
| Restart | The start of a system after a stop. |
| Reference result | The result that the reference evaluator gives for specified inputs. |
| Type check | A check that a value has a permitted type. |
| Conformance | Agreement with specified rules. |
| Processor | The part of a computer that does calculations and controls operations. |
| Processor core | A part of a processor that can do a sequence of instructions. |
| Nanocore | A unit of processor use. One billion nanocores are equivalent to the use of one full processor core. |
| Arithmetic mean | The sum of the values divided by the number of values. The number of values must be more than zero. |
| Poll overlap | A time interval before the last source position that a collector examines again. |
| Poll | One operation in which a collector requests data from a source. |
| Azure Monitor | An Azure service that collects and supplies measurements and other data about resources. |
| Azure Event Hubs | An Azure service that receives and supplies streams of events. |
| Event hub | A stream in Azure Event Hubs. The stream can have more than one partition. |
| UTC | Coordinated Universal Time. The letter `Z` at the end of a time identifies UTC. |
| JSON | A text format for data. A JSON object contains names and their values. |
| NDJSON | A text format that has one JSON value on each line. |
| Sample | One value from a measurement. |
| Screenshot | A picture of the information on a screen at a specified time. |
| Control input | A record or a parameter that changes one condition in a test. |
| Python | A programming language. |
| Playwright | Software that controls a browser for a test. |
| SHA-256 | A calculation that gives a digest of 256 bits for a sequence of bytes. |
| Metric | A measurement of a specified property. |
| Test control | An input or condition that gives a known result in a test. |
| Source code | The text of a computer program. |
| Offline test | A test that uses only local inputs and software. |
| Live service | A service that operates in a system other than the test system. |
| Browser | Software that shows a web page and lets a user operate its controls. |
| Test fixture | The data and configuration for a test. |
| Synthetic data | Data that an investigator makes for a test. |
| Public data | Data that all persons have permission to see. |
| Private data | Data that only persons with permission can see. |
| Credential | Data that give access to a system. |
| Campaign | One test on a separate cluster and day with nine specified conditions. |
| Roster | All items that a specified test must include. |
| Abstention | No definite answer at a specified cut. |
| Precision | The fraction of positive answers that are correct. |
| Recall | The fraction of actual positive cases that have a correct positive answer. |
| Percentile | A value at a specified percentage position in an ordered set of measurements. |
| Settlement | The decision of a broker about the result of a delivery. |
| Scorer | A program that compares answers with independent results. |
| Tuple | A sequence of values in a specified order. |
| Tombstone | A record of the key and version of a deletion. |
| Manifest | A file that identifies the items and versions for a specified operation. |
| Image | A set of files that a system uses to start a container. |
| Rollup | A calculation that combines values from more than one group or window. |
| Pilot | A test with a smaller scope than the specified study. |
| Accessibility | The ability of persons with different capabilities to use a product. |
| Run ID | The ID of one operation of a host between start and stop. |
| WebSocket | A connection that lets the client and the server send messages in both directions. |
| Origin | The protocol, host name and port of a web page. |
| Preflight request | A request from the browser to check the permitted operations before it sends another request. |
| CORS | Cross-Origin Resource Sharing. Rules that let a browser check which other origins can use a service. |
| Sink | The last operator of a rule. It supplies data to the output graph. |
| Scope of a preview | The input history and graphs that a preview uses. |
| Nanosecond | One billionth of a second. |
| Gigabyte (GB) | One billion bytes. |
| Gibibyte (GiB) | 1,073,741,824 bytes. |
| Rattle in Sattle | A game in Canvas. The player checks a projection as the input changes. |
| Case | A question with an input graph and a required result for each revision. |
| Tag | A text value that identifies an item in a case. |
| Observer | The software that collects evidence and makes the graphs under test. |
| Storage volume | A storage location that a container can use. |
| Helm | A tool that installs a set of Kubernetes definitions. |
| Bicep | A language for Azure resource definitions. |
| Vite | Software that builds a web application and serves it for development. |
| Bearer token | A credential that a client sends to obtain access to a server. |
| UTF-8 | A format that represents each character with one or more bytes. |
| Trigger | A condition that starts a specified operation. |
| Azure Application Insights | An Azure Monitor service that collects application data about requests and dependencies. |
| OpenTelemetry | A specification and software for the collection and transfer of telemetry. |
| Telemetry | Data that a system supplies about its operation. |
| Trace | A set of related records for one operation across one or more systems. |
| Span | A record of one part of a trace. Each span has an ID and time information. |
| OTLP | The OpenTelemetry Protocol for the transfer of telemetry. |
| Network Watcher | An Azure service that supplies information about network operation. |
| Opaque ID | An ID that a reader can compare without access to the original name. |
| DNS | Domain Name System. A system that relates names to network addresses and other records. |
| HMAC | A code that uses a secret key and a hash function to identify data. |
| TCP | Transmission Control Protocol. A network protocol that transfers an ordered stream of bytes between two endpoints. |
| SYN | A TCP flag that requests the synchronization of sequence numbers at the start of a connection. |
| ACK | A TCP flag that indicates that the acknowledgement number is valid. |
| ReplicaSet | A Kubernetes controller that keeps a specified number of pod replicas. |
| Tabster | Software that controls keyboard focus in a web application. |
| Focus guard | An element that moves keyboard focus into or out of a group of controls. |
| AMQP | Advanced Message Queuing Protocol. A protocol for message transfer and settlement. |
| Workload identity | An identity that software uses to obtain access to a service. |
| Fixpoint | A state that does not change when the same rule is applied again. |
| ETag | An identifier that an HTTP server can assign to a version of a resource. |
| Meter | A description of a measurement in Canvas. It can specify a unit and a range for the display. |
| Census | A count of all items in a specified set at a specified time. |
| Calibration | A comparison of an instrument with an independent reference under specified conditions. |
| Compaction | An operation that moves data in memory to reduce the spaces between the parts that remain in use. |
