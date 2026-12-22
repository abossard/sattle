import { change, cut, entity, fields, call, key, literal, projection, reference, time } from "./exercise.mjs";

function ships(example, hidden) {
  const report = { tag: "Text", species: "Text", sex: "Text" };
  const lists = ["NorthRow", "SouthRow", "SameAsRow"];
  const first = example ? "P" : hidden ? "R" : "J";
  const other = example ? "Q" : hidden ? "D" : "K";
  const passenger = (boat, tag, species, sex, copy = "") =>
    change(boat + "Row", boat + tag + copy, { tag, species, sex });
  const vet = (tag, withdraw = false) => change("SameAsRow", "vet-" + tag, withdraw ? undefined : { tag });
  const sex = hidden ? "M" : "F";
  const cuts = [
    cut(0, passenger("North", first, "Hare", sex), passenger("South", first, "Hare", sex),
      passenger("North", other, "Hare", "M"), passenger("North", other, "Hare", "M", "-copy")),
    cut(1, vet(first)),
    cut(2, passenger("South", other, "Hare", "M"), ...(example ? [] : [passenger("South", "T", "Heron", "F")])),
    cut(3, vet(first, true)),
  ];
  if (!example) cuts.push(cut(4, vet(other), passenger("North", "Y", "Heron", hidden ? "F" : "M")),
    cut(5, hidden ? vet(other, true) : vet(first)));
  const initial = {};
  if (example) {
    const { program, add, rows, node, summarize } = projection("passengers", lists);
    const north = rows("NorthRow"), south = rows("SouthRow");
    const props = fields("", "tag", "species", "sex");
    node("north", north, "Passenger", props);
    node("south", south, "Passenger", props, key("south", reference("tag")));
    add("vet", "link", { link: { policy: "confirmed", left: key("passenger", reference("tag")),
      right: key("south", reference("tag")), confidence: 0.5 } }, rows("SameAsRow"));
    const both = add("both", "union", {}, north, south);
    const labels = add("labels", "distinct", {}, both);
    const totals = summarize("totals", labels, { tag: reference("species") }, { total: call("count") });
    node("tickets", totals, "Ticket", fields("", "tag", "total"));
    initial.passengers = program;
  }
  return {
    title: "Two ships", sender: "the vet",
    letter: example ? "Each boat has a hare with tag P. Can you make my confirmation count?"
      : "The two boats delivered shipment C24. How many animals of each species did we receive?",
    requirements: [
      "In passengers, write a Passenger with tag, species and sex for each tag on each boat. Use the passenger identity for NorthRow and south for SouthRow. Each identity uses tag.",
      "A SameAsRow confirms that the two tags name one animal. Use link with policy confirmed. Set confidence to 1. A withdrawal cancels the match.",
      "Combine both lists with union. Use distinct to count each printed tag once per species. Write a Ticket with the species as tag and the count as total. The vet can change the animal count without changing this count.",
      ...example ? [] : ["In manifest, read passengers. Write a Tally for each species. Use the species as tag. Put the animal count in total and the count with sex F in females."],
    ],
    sources: { NorthRow: report, SouthRow: report, SameAsRow: { tag: "Text" } },
    types: { Passenger: { species: "Text", sex: "Text" }, Ticket: { total: "Integer" },
      ...!example && { Tally: { total: "Integer", females: "Integer" } } },
    domains: [{ name: "south", type: "Passenger", components: [{ name: "tag", type: "Text" }] }],
    equivalences: [{ name: "confirmed", left: "passenger", right: "south", mode: "assert", threshold: 1 }],
    ports: { passengers: lists, ...!example && { manifest: ["passengers"] } },
    cuts, initial, required: ["union", "distinct", "link"],
    steps: example ? [
      "Find both P tags at 06:00. Each boat can issue the same tag. Read the two Passenger IDs.",
      "In Debug, compare both and labels. The two wires enter the same port of union. The columns must agree. The weight shows how many copies reached the operation. Distinct keeps one copy.",
      "At 06:01 the vet confirms P. The link operation joins identities. It has no output rows. Its policy requires confidence 1. Change 0.5 in vet to 1.",
      "Compare 06:01 with 06:03. If the two passengers stay together, check which input supplies the link. Only the vet can confirm a match.",
    ] : [
      "You combined two reports with union. Select the repeated row in the north list. Compare its weight before and after distinct. One printed tag needs one place on the ticket.",
      "Compare the Passenger IDs for J at 06:00 and 06:01. Equal names alone cannot prove a match. If the animals share an ID before the vet confirms J, check the identity domain for each boat.",
      "Read Passenger in manifest. The count for Hare increases when the vet withdraws the match at 06:03. The Ticket total stays the same. If both totals stay the same, check which nodes you counted.",
    ],
    prediction: "If the vet withdraws a match, will the number of printed tags also change?",
    proof: example ? undefined : { question: "Select the first withdrawal that separates two passengers.", index: 3, key: "vet-" + first },
    debrief: "The corrected list for C24 includes a heron. Find all the food it needs.",
    expected({ rows }) {
      const confirmed = new Set(rows("SameAsRow").map(r => r.tag));
      const passengers = new Map(), labels = new Map();
      for (const [boat, domain] of [["NorthRow", "passenger"], ["SouthRow", "south"]]) {
        for (const r of rows(boat)) {
          const label = domain + "/" + r.tag;
          const id = confirmed.has(r.tag) ? "both/" + r.tag : label;
          if (!passengers.has(id)) passengers.set(id, { ...entity("Passenger", id, r), identities: [] });
          const { identities } = passengers.get(id);
          if (!identities.some(([d]) => d === domain)) identities.push([domain, r.tag]);
          if (!labels.has(r.species)) labels.set(r.species, new Set());
          labels.get(r.species).add(r.tag);
        }
      }
      const animals = [...passengers.values()];
      const tickets = [...labels].map(([species, tags]) => entity("Ticket", species, { total: tags.size }));
      const result = { passengers: [...animals, ...tickets] };
      if (!example) result.manifest = [...labels.keys()].map(species => {
        const group = animals.filter(a => a.properties.species === species);
        return entity("Tally", species, { total: group.length, females: group.filter(a => a.properties.sex === "F").length });
      });
      return result;
    },
  };
}

function loans(example, hidden) {
  const book = example ? "A1" : hidden ? "R6" : "H17";
  const loan = (id, title, tick, borrower) => change("LoanRow", id, { book: title, tick, borrower, action: borrower ? "Lent" : "Returned" });
  const cuts = [
    cut(0, loan("entry1", book, 1, "Jo")),
    cut(1, loan("entry2", book, 7, example ? "Ana" : hidden ? "Kim" : "Mira")),
    cut(2, loan("entry3", book, 4, "")),
  ];
  if (!example) {
    cuts[0].records.push(loan("entry4", "P3", 2, "Leo"));
    cuts.push(cut(3, loan("entry5", "P3", 9, "")), cut(4, loan("entry4", "P3", 3, "Jan")),
      cut(5, hidden ? change("LoanRow", "entry2") : change("LoanRow", "entry5")));
  }
  const initial = {};
  if (example) {
    const { program, rows, summarize, node } = projection("loans", ["LoanRow"]);
    const latest = summarize("latest", rows("LoanRow"), { tag: reference("book") },
      { borrower: call("arg_min", reference("tick"), reference("borrower")) });
    node("books", latest, "Book", fields("", "tag", "borrower"));
    initial.loans = program;
  }
  return {
    title: "The last loan", sender: "the librarian",
    letter: example ? "I received a return slip after a new loan. Who has A1 now?"
      : "Who borrowed inspection book " + book + "? What does each book record show at each visit?",
    requirements: [
      "In loans, write one Book per book number. Use the number as tag. The tick is the event time in minutes after 05:00. The archive time tells you when the record arrived.",
      "Use arg_max to get the borrower at the latest tick. An empty borrower means that the book came back.",
      ...example ? [] : ["Keep action and tick from that same row. If the library withdraws a slip, use the latest remaining event."],
    ],
    sources: { LoanRow: { book: "Text", tick: "Integer", borrower: "Text", action: "Text" } },
    types: { Book: { borrower: "Text", ...!example && { action: "Text", tick: "Integer" } } },
    ports: { loans: ["LoanRow"] }, cuts, initial, required: ["arg_max"],
    steps: example ? [
      "Compare the event times on the slips at 06:02. The slip with tick 4 arrived after the slip with tick 7.",
      "Open latest. The group key book keeps each book separate. The first argument orders the rows. The second tells Sattle which value to take.",
      "Change arg_min to arg_max. Compare 06:01 with 06:02. If the borrower changes, check that tick comes first.",
      "To keep other fields from the same row, give each arg_max the same first argument.",
    ] : [
      "You used the event time to find a row in each book group. Compare the two times on the slip that arrived at 06:02. The return at tick 4 came before the loan at tick 7.",
      "If H17 shows Returned at 06:02, check the order in arg_max. The arrival order can put an older event last.",
      "At 06:05 the library withdraws a slip for P3. Compare action, borrower and tick with the remaining slip. If only one field changes, check that all three come from the same event.",
    ],
    prediction: "Can the return at tick 4 cancel a loan at tick 7?",
    proof: example ? undefined : { question: "Which slip named the borrower of " + book + " at 06:02?", index: 1, key: "entry2" },
    debrief: "Mira borrowed H17. Her inspection book contains the weights from two hives.",
    expected({ rows }) {
      const latest = new Map();
      for (const row of rows("LoanRow").sort((a, b) => a.tick - b.tick)) latest.set(row.book, row);
      return { loans: [...latest.values()].map(({ book, borrower, action, tick }) =>
        entity("Book", book, { borrower, ...!example && { action, tick } })) };
    },
  };
}

const scaleFields = { tag: "Text", hive: "Text", hour: "Text", tick: "Integer", grams: "Integer", at: "Instant" };

function weights(example, hidden) {
  const weight = (hive, tick, grams) => {
    const at = time(tick - 120), tag = hive + tick;
    return change("WeightRow", tag, { tag, hive, hour: at.slice(11, 13), tick, grams, at });
  };
  if (example) return [
    cut(0, weight("Elm", 60, 210), weight("Elm", 119, 222)), cut(1, weight("Elm", 91, 260)),
    cut(2, weight("Elm", 119, 205)),
  ];
  const last = hidden ? 0 : 365;
  return [
    cut(0, weight("Fern", 8, 260), weight("Fern", 54, hidden ? 250 : 281), weight("Fern", 60, 300),
      weight("Fern", 119, last), weight("Bay", 64, hidden ? 223 : 157), weight("Bay", 119, 171)),
    cut(1, weight("Fern", 90, hidden ? 410 : 386), weight("Bay", 120, 0)),
    cut(3, weight("Bay", 122, hidden ? 0 : 169)),
    cut(5, weight("Bay", 124, 172)),
    cut(6, weight("Fern", 125, last)),
    cut(7, weight("Fern", 126, hidden ? 289 : 0)),
    cut(12, weight("Fern", 119, hidden ? 290 : 342), weight("Bay", 131, 172)),
  ];
}

function gains(rows, now, example) {
  const closed = rows("WeightRow").filter(r => Number(r.hour) < Number(now.slice(11, 13)));
  return Object.values(Object.groupBy(closed, r => r.hive + "/" + r.hour)).map(group => {
    group.sort((a, b) => a.at.localeCompare(b.at));
    const { hive, hour, grams } = group[0];
    const gain = group.at(-1).grams - grams;
    return example ? entity("Gain", hive, { gain }) : entity("Gain", hive + "/" + hour, { hive, hour, gain });
  });
}

function scales(example, hidden) {
  const initial = {};
  if (example) {
    const { program, rows, add, summarize, node } = projection("gains", ["WeightRow"]);
    Object.assign(program.inputs[0], { time: "at", lateness: "3h" });
    const hours = add("hours", "window", { window: { time: "at", period: "1h" } }, rows("WeightRow"));
    const readings = summarize("readings", hours, { tag: reference("hive"), windowStart: reference("windowStart") },
      { first: call("arg_min", reference("tick"), reference("grams")), last: call("arg_max", reference("tick"), reference("grams")) });
    node("change", readings, "Gain", { tag: reference("tag"), gain: call("+", reference("last"), reference("first")) });
    initial.gains = program;
  }
  return {
    title: "The hive scales", sender: "Mira, the inspector",
    letter: example ? "How much weight did Elm gain in the hour from 05:00? I sent a correction."
      : "How many grams did each hive gain in each complete hour? Check my correction to the record for Fern.",
    requirements: [
      "Read WeightRow in gains. The field at gives the start of a minute. The tick counts minutes from 04:00. Use window to group the readings by event hour. Include late corrections.",
      "For each hive and closed hour with readings, subtract the first weight from the last. Keep negative results. Use gain for this value.",
      example ? "Write a Gain with the hive name as tag." :
        "Write one Gain per hive and closed hour. Keep hive, hour and gain. Join hive and hour with / for the tag, as in Fern/05. Omit the hour that is still open.",
    ],
    sources: { WeightRow: scaleFields },
    types: { Gain: { gain: "Integer", ...!example && { hive: "Text", hour: "Text" } } },
    ports: { gains: ["WeightRow"] }, cuts: weights(example, hidden), initial, required: ["rows", "window"],
    steps: example ? [
      "Inspect the input. The time field at gives the event time. The lateness setting tells Sattle how late the rows can be. Set both fields on a timed input.",
      "Select hours. A period of 1h places each reading in one hour. In readings, group by hive and windowStart. The hour closes when the clock reaches its end.",
      "Read the first and last rows by tick. The heaviest reading can be in the middle. In change, replace + with - to subtract the first weight from the last.",
      "Try another calculation. Use + and apply negate to the first weight. The gain must stay the same. If the sign changes, check which weight you made negative.",
      "Compare 06:00 and 06:02. If the earlier result disappears from the display, select the earlier revision. For several hours, include the hour in the output key.",
    ] : [
      "You divided the readings into hours by event time. Compare Fern/04 and Fern/05. If one result replaces the other, check that the identity includes the hour.",
      "At 06:01, a reading from 05:30 arrives. It is heavier than either end reading. If the gain changes, check whether you selected the largest weight instead of the last weight.",
      "Compare Fern/05 at 06:00 and 06:12. The corrected 05:59 weight changes the gain. The earlier revision still gives the original calculation. The 06:00 hour stays open.",
    ],
    prediction: "Will a heavier reading between the first and last readings change the gain?",
    proof: example ? undefined : { question: "Which correction changed the gain for Fern in the 05:00 hour?", index: 6, key: "Fern119" },
    debrief: "The correction reached the archive at 06:12. Keep the gains projection for the check of missing readings. First examine the warning at the lighthouse.",
    expected: ({ rows, time }) => ({ gains: gains(rows, time, example) }),
  };
}

function lighthouse(example, hidden) {
  const tag = example ? "Dock" : "West";
  const speeds = example ? [50, 68, 60, 60, 65, 62] : hidden
    ? [55, 65, 67, 60, 69, 70, null, 71, 67, 66, 40, 31, 35, 33]
    : [50, 61, 60, 62, 64, 65, 39, 33, 40, 36, 30, 35];
  const cuts = speeds.map((speed, i) => cut(i + 1, ...speed === null ? [] :
    [change("WindRow", tag + i, { tag, at: time(i), speed })]));
  const initial = {};
  if (example) {
    const { program, add, rows, summarize, node } = projection("lights", ["WindRow"]);
    Object.assign(program.inputs[0], { time: "at", lateness: "0s" });
    const minutes = add("minutes", "window", { window: { time: "at", period: "1m" } }, rows("WindRow"));
    const peaks = summarize("peaks", minutes, fields("", "tag", "windowStart"), { speed: call("max", reference("speed")) });
    const limits = add("limits", "values", { values: { columns: { tag: "Text", high: "Integer", needed: "Integer" },
      rows: [{ tag, high: 60, needed: 1 }] } });
    const run = call("iff", call(">", call("coalesce", reference("peak"), reference("high")), reference("high")), call("+", reference("run"), literal(1)), literal(0));
    const lamp = add("lamp", "fold", { fold: {
      by: ["tag"], policy: ["high", "needed"], observe: { peak: call("max", reference("speed")) },
      state: { run: { start: literal(0), next: run },
        flag: { start: literal("Clear"), next: call("iff", call(">=", run, reference("needed")), literal("Hold"), reference("flag")) } },
      show: "flag",
    } }, peaks, limits);
    const latest = summarize("latest", lamp, { tag: reference("tag") }, { flag: call("arg_max", reference("windowStart"), reference("to")) });
    node("signal", latest, "Beacon", fields("", "tag", "flag"));
    initial.lights = program;
  }
  return {
    title: "The lighthouse", sender: "the lighthouse keeper",
    letter: example ? "One gust triggered Hold at the dock. Can you make the lamp wait for two high minutes?"
      : "Which signal must I show at West after each minute? The dispatcher needs the history of the lamp.",
    requirements: [
      "Read WindRow in lights. Use values for the table of limits. Use fold to keep the previous count. The field at gives the start of a minute. Check the wind speed when that minute ends.",
      example ? "Start at Clear. Set Hold after two consecutive minutes above 60. Keep Hold until the end of this exercise."
        : "Start at Clear. Set Hold after three consecutive minutes above 60. Set Clear after three consecutive minutes below 40. Keep the previous signal at other times. A missing minute breaks both sequences.",
      "Write a Beacon for the station. Copy tag and put the signal in flag.",
    ],
    sources: { WindRow: { tag: "Text", at: "Instant", speed: "Integer" } },
    types: { Beacon: { flag: "Text" } }, ports: { lights: ["WindRow"] }, cuts, initial, required: ["fold", "values"],
    steps: example ? [
      "In minutes, set the period to one minute (1m). Set lateness to 0s on the input. The fold reads each minute when it ends. Peaks supplies one maximum speed per minute.",
      "Select lamp. Connect the readings to in and limits to policy. Both have the key tag. The fold observes the maximum speed and keeps the previous count in run.",
      "Each next expression reads the previous state. The expression for flag tests the new count. If there is no peak, coalesce supplies the limit so the count returns to zero.",
      "In limits, change needed from 1 to 2. In Debug, check the to column of lamp. It shows the first signal and each change. Check that one gust leaves the lamp at Clear.",
      "Try <= in both tests against high. Then try <. At 06:04 two readings of exactly 60 separate these results. Restore > in both places.",
      "A second count can track low speeds. Keep both counts separate. Change flag only when a sequence reaches its limit.",
    ] : [
      "You used a policy table for the limits and a fold to remember the signal. The minutes that end at 06:04, 06:05 and 06:06 all have speeds above 60.",
      "If Hold appears one minute late, inspect the comparison for flag. Each next expression reads the old counts. The third high speed must count in this step.",
      "At 06:09 a speed of 40 ends a low sequence. If the lamp shows Clear, check the lower limit. Only a speed below 40 counts. The next three lows change the signal at 06:12.",
    ],
    prediction: "Which two minutes can change the signal after a single gust?",
    proof: example ? undefined : { question: "Which wind record first changed the lamp to Hold?", index: hidden ? 9 : 5, key: tag + (hidden ? 9 : 5) },
    debrief: "The lamp can stay unchanged while the readings change. Check what the scales reported during the warning.",
    expected({ rows }) {
      const readings = new Map(rows("WindRow").map(r => [Date.parse(r.at), r.speed]));
      let flag = "Clear";
      for (const at of [...readings.keys()].sort((a, b) => a - b)) {
        const recent = Array.from({ length: example ? 2 : 3 }, (_, n) => readings.get(at - n * 60000));
        if (recent.every(v => v > 60)) flag = "Hold";
        if (!example && recent.every(v => v < 40)) flag = "Clear";
      }
      return { lights: [entity("Beacon", tag, { flag })] };
    },
  };
}

function silence(example, hidden) {
  const gauge = (minute, grams, pulses) => change("GaugeRow", "Elm" + minute,
    { tag: "Elm" + minute, hive: "Elm", grams, pulses, at: time(minute) });
  const cuts = example ? [
    cut(0, gauge(-1, 125, 120)), cut(1, gauge(0, 0, 60)), cut(2), cut(4), cut(5, gauge(4, 0, 60)),
  ] : weights(false, hidden).map(({ time, records }) => ({ time, records: records.flatMap(r =>
    [r, change("GaugeRow", "scale-" + r.key, { tag: r.values.tag, hive: r.values.hive, grams: r.values.grams, at: r.values.at })]) }));
  const source = projection("scales", ["GaugeRow"]);
  Object.assign(source.program.inputs[0], { time: "at", lateness: "3h" });
  const samples = source.rows("GaugeRow");
  source.node("records", samples, "Sample", fields("", "tag", "hive", "grams", "at"));
  const minutes = source.add("minutes", "window", { window: { time: "at", period: "1m" } }, samples);
  const measures = source.summarize("measures", minutes, { tag: reference("hive"), windowStart: reference("windowStart") },
    { load: call("max", reference("grams")), ...example && { pulses: call("sum", reference("pulses")) } });
  source.node("devices", measures, "Scale", { ...fields("", "tag", "load"), ...example && { pulses: reference("pulses") } });
  const initial = {};
  if (example) {
    const { program, add, match, project, node, summarize } = projection("watch", ["scales"]);
    const records = project("records", match("samples", "scales", "Sample"), {
      ...fields("a.", "tag", "hive", "grams"), end: call("shift", reference("a.at"), literal("1m")),
    });
    const kept = add("kept", "retain", { retain: { time: "end", age: "4m" } }, records);
    node("evidence", kept, "Proof", fields("", "tag", "hive", "grams"));
    const devices = project("devices", match("scales", "scales", "Scale"), { scale: reference("a"), tag: reference("a.tag") });
    const readings = add("readings", "series", { graph: "scales", series: {
      element: "scale", properties: ["load", "pulses"], lookback: "1h", lateness: "0s", freshness: "3m",
    } }, devices);
    const rates = add("rates", "extend", { columns: { perSecond: call("rate", reference("pulses")) } }, readings);
    const limits = add("limits", "values", { values: { columns: { tag: "Text", limit: "Integer" }, rows: [{ tag: "Elm", limit: 3 }] } });
    const missing = call("iff", call("==", reference("n"), literal(0)),
      call("iff", call("<", reference("gap"), reference("limit")), call("+", reference("gap"), literal(1)), reference("limit")), literal(0));
    const changes = add("silence", "fold", { fold: {
      by: ["tag"], policy: ["limit"], observe: {
        n: call("count", reference("load")), low: call("min", reference("load")), peak: call("max", reference("perSecond")),
      },
      state: {
        gap: { start: literal(0), next: missing },
        condition: { start: literal("Reported"), next: call("iff", call("==", reference("n"), literal(0)),
          call("iff", call(">=", missing, reference("limit")), literal("Expired"), literal("Missing")),
          call("iff", call("==", call("coalesce", reference("low"), literal(-1)), literal(0)), literal("Zero"), literal("Reported"))) },
      }, show: "condition",
    } }, rates, limits);
    const last = summarize("latest", changes, { tag: reference("tag") }, { condition: call("arg_max", reference("windowStart"), reference("to")) });
    node("hives", last, "Hive", fields("", "tag", "condition"));
    initial.watch = program;
  }
  const limit = example ? 3 : 5;
  return {
    title: "The silent hive", sender: "Mira, the inspector",
    letter: example ? "Why does a reading stay on the board after the scale shows Expired?"
      : "Did the scale send a zero or did it stop sending readings? Show the evidence for each hive with its earlier gain.",
    requirements: [
      "Read scales in watch. Write one Hive per Scale. Copy tag. Use series to read load in grams. Use the last complete minute for condition. A reading of zero gives Zero. Other readings give Reported.",
      "One minute without a reading gives Missing. After " + limit + " consecutive minutes without a reading, show Expired. Any new reading ends the gap.",
      "The field at gives the start of a sample minute. Use retain to keep a Proof with tag, hive and grams for each Sample. Remove it exactly " + limit + " minutes after the sample minute ends.",
      ...example ? [] : ["Read your gains graph from case 11. For each Hive, copy the gain from the closed hour 05. Keep it during a gap. GaugeRow and WeightRow report the same readings to separate graphs."],
    ],
    sources: {
      GaugeRow: { tag: "Text", hive: "Text", grams: "Integer", at: "Instant", ...example && { pulses: "Integer" } },
      ...!example && { WeightRow: scaleFields },
    },
    types: {
      Scale: { load: { type: "Integer", optional: true, events: { temporality: "gauge", combine: "max", period: "1m" } },
        ...example && { pulses: { type: "Integer", optional: true, events: { temporality: "delta", combine: "sum", period: "1m" } } } },
      Sample: { hive: "Text", grams: "Integer", at: "Instant" }, Proof: { hive: "Text", grams: "Integer" },
      Hive: { condition: "Text", ...!example && { gain: "Integer" } },
      ...!example && { Gain: { hive: "Text", hour: "Text", gain: "Integer" } },
    },
    ports: { scales: ["GaugeRow"], ...!example && { gains: ["WeightRow"] }, watch: example ? ["scales"] : ["scales", "gains"] },
    fixed: { scales: source.program }, ...!example && { inherited: { gains: 11 } },
    initial, cuts, required: ["series", "retain"],
    steps: example ? [
      "At 06:00, inspect readings in Debug. A series reads the values of a property over time. It needs the Scale element. Set the lookback long enough to include the last reading.",
      "Inspect rates. The scale sent 120 pulses in one minute. This count is a delta. The rate function gives 2 pulses per second. Try rate on load. A weight is a measurement at one time, so restore pulses.",
      "At 06:01, inspect silence. The fold counts one value with a minimum of zero. At 06:02 it counts no value. The limit is 3. Watch condition change again at 06:04.",
      "Follow the Sample rows in records. The shift function adds one minute to get the end time. Retain uses this time to remove old rows. It needs ordinary rows before a window.",
      "Change the age in kept from 4m to 3m. At 06:04 the last Proof must disappear. Check that a second zero ends the silence at 06:05.",
    ] : [
      "You read a series of weights and used retain on the separate Sample rows. Compare Bay and Fern at 06:01. Bay reports zero. Fern sends no reading. If both show Zero, inspect the observation count.",
      "At 06:05 the last Proof for Fern expires. If it disappears one minute early, check the time you used for retain. The time limit starts at the end of the sample minute.",
      "At 06:06 Fern reports the same weight again. The new time ends the gap. At 06:12 the correction changes the earlier gain. Match each Hive to the result for the same hive and hour in gains.",
    ],
    prediction: "What should a new reading of zero do after the previous zero expires?",
    proof: example ? undefined : { question: "Which GaugeRow ended the silence at Fern without a change in weight?", index: 4, key: "scale-Fern125" },
    debrief: "A missing reading does not prove that a hive lost weight. The courier carried a correction. Follow the letter through town.",
    expected({ rows, time }) {
      const readings = rows("GaugeRow");
      const age = r => (Date.parse(time) - Date.parse(r.at)) / 60000 - 1;
      const watch = readings.filter(r => age(r) < limit).map(({ tag, hive, grams }) => entity("Proof", tag, { hive, grams }));
      const result = { watch };
      if (!example) result.gains = gains(rows, time, false);
      for (const [tag, group] of Object.entries(Object.groupBy(readings, r => r.hive))) {
        const last = group.sort((a, b) => age(a) - age(b))[0];
        const condition = age(last) >= limit ? "Expired" : age(last) > 0 ? "Missing" : last.grams === 0 ? "Zero" : "Reported";
        const gain = result.gains?.find(g => g.tag === tag + "/05").properties.gain;
        watch.push(entity("Hive", tag, { condition, ...!example && { gain } }));
      }
      return result;
    },
  };
}

export function signals(number, example, hidden) {
  const lesson = { 8: ships, 10: loans, 11: scales, 12: lighthouse, 13: silence }[number];
  const { initial, prediction, debrief, proof, ...task } = lesson(example, hidden);
  return example ? { ...task, initial, prediction } : { ...task, debrief, proof };
}
