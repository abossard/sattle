import { change, cut, entity, fields, call, projection, reference, relation, time } from "./exercise.mjs";

function baseline(hidden) {
  const sample = (tag, title, amount) => change("PrintRow", tag, title ? { tag, title, amount } : undefined);
  return {
    title: "The print shop",
    letter: "Which print jobs still need paper? How many sheets does each one need?",
    requirements: [
      "In orders, read PrintRow. Make one Job with tag, title and amount for each record with an amount above zero. The amount is the number of sheets.",
      "Use the job identity with one Text tag. Keep jobs with the same title separate.",
    ],
    sources: { PrintRow: { tag: "Text", title: "Text", amount: "Integer" } },
    types: { Job: { title: "Text", amount: "Integer" } },
    ports: { orders: ["PrintRow"] },
    cuts: [
      cut(0, sample("East", "Map", 5), sample("West", "Map", 0), sample("South", "List", hidden ? 0 : 3)),
      cut(1, sample("West", "Map", hidden ? 6 : 2), sample("East", "Map", 5)),
      cut(2, sample("East"), sample("West", "Map", 0), sample("North", "Map", hidden ? 1 : 0)),
    ],
    expected: ({ rows }) => ({ orders: rows("PrintRow").filter(r => r.amount > 0).map(r => entity("Job", r.tag, r)) }),
  };
}

function stores(prefix, units, extra, later) {
  const depot = (tag, title) => change("DepotRow", prefix + tag, { tag: prefix + tag, title });
  const parcel = (tag, site, count) => change("ParcelRow", prefix + tag,
    site && { tag: prefix + tag, depot: prefix + site, units: count });
  return {
    title: "The two depots",
    letter: "The depots have the same name. Which parcels belong to each depot? How many units does each depot have?",
    requirements: [
      "Define the model. Connect both sources to store. Make a Depot with tag and title for each DepotRow. Make a Parcel with tag and units for each ParcelRow. Draw Stores from the depot to the parcel. The depot field gives the depot tag.",
      "In stock, read store. Make one Stock for each depot with parcels. Use the depot tag, the number of parcels in total and the sum of units in units. Count each parcel once.",
      "Use Text for tags and titles. Use Integer for units and total. Use each type name in lower case as its identity domain. Use the Text component tag. Keep both depots separate when the names agree.",
    ],
    model: true,
    sources: { DepotRow: { tag: "Text", title: "Text" }, ParcelRow: { tag: "Text", depot: "Text", units: "Integer" } },
    types: { Depot: { title: "Text" }, Parcel: { units: "Integer" }, Stock: { total: "Integer", units: "Integer" } },
    links: { Stores: ["Depot", "Parcel"] },
    ports: { store: ["DepotRow", "ParcelRow"], stock: ["store"] },
    cuts: [
      cut(0, depot("1", "Mill"), depot("2", "Mill"), parcel("A", "1", units), parcel("B", "1", units), parcel("C", "2", 1)),
      cut(1, parcel("A", "1", units), parcel("B", "2", extra)),
      cut(2, parcel("C"), depot("2", "Hill"), parcel("A", "1", 0)),
      cut(3, parcel("B"), parcel("D", "1", extra), ...later ? [depot("3", "Mill"), parcel("E", "3", units), parcel("F", "3", 0)] : []),
      cut(4, parcel("B", "1", units), parcel("D", "2", 1)),
      ...later ? [cut(6, parcel("F"), parcel("A", "3", extra), parcel("E", "1", extra))] : [],
    ],
    expected({ rows }) {
      const depots = rows("DepotRow"), parcels = rows("ParcelRow");
      return {
        store: [
          ...depots.map(d => entity("Depot", d.tag, { title: d.title })),
          ...parcels.flatMap(p => [entity("Parcel", p.tag, { units: p.units }), relation("Stores", "Depot/" + p.depot, "Parcel/" + p.tag)]),
        ],
        stock: depots.flatMap(({ tag }) => {
          const stored = parcels.filter(p => p.depot === tag);
          return stored.length ? [entity("Stock", tag, { total: stored.length, units: stored.reduce((n, p) => n + p.units, 0) })] : [];
        }),
      };
    },
    proof: { question: "Which parcel first moved between the depots? Select its correction.", index: 1, key: prefix + "B" },
  };
}

function meters(prefix, first, last, lag, later) {
  const sample = (meter, minute, amount) => change("SampleRow", prefix + meter + minute, amount === undefined ? undefined :
    { meter: prefix + meter, tick: minute, amount, at: time(minute) });
  const { program, rows, add, summarize, node } = projection("report", ["SampleRow"]);
  Object.assign(program.inputs[0], { time: "at", lateness: "30m" });
  const recent = add("recent", "retain", { retain: { time: "at", age: "4m" } }, rows("SampleRow"));
  const choose = field => call("arg_min", reference("tick"), reference(field));
  const chosen = summarize("chosen", recent, { tag: reference("meter") }, { tick: choose("tick"), amount: choose("amount") });
  node("instruments", chosen, "Meter", fields("", "tag", "tick", "amount"));
  return {
    title: "The cooling circuit",
    letter: "The control room sees the wrong reading. At which revision did the first error occur? Find the first incorrect row in Debug. Repair the projection.",
    requirements: [
      "In report, show the latest reading by event time for each meter. Use the meter code as the Meter tag. Keep tick and amount from that reading. A tick counts minutes from 06:00. The field at gives its event time.",
      "A reading expires exactly four minutes after the event. Omit a meter when all its readings expire. A zero is a reading. Use the latest correction available at each revision.",
    ],
    sources: { SampleRow: { meter: "Text", tick: "Integer", amount: "Integer", at: "Instant" } },
    types: { Meter: { tick: "Integer", amount: "Integer" } },
    ports: { report: ["SampleRow"] }, initial: { report: program },
    cuts: [
      cut(0, sample("A", 0, first), sample("B", 0, 0)),
      cut(1, sample("A", 0, first), ...(lag ? [sample("B", 0, last)] : [sample("A", 1, last)])),
      cut(2, sample("A", 2, first + last)),
      cut(3, sample("A", 1, 0), sample("A", 2, last + 2)),
      cut(4, sample("A", 2), sample("C", 4, 0)),
      cut(5, sample("C", 4, 0)),
      cut(8, sample("B", 7, first)),
      ...later ? [cut(9, sample("C", 8, 1), sample("B", 6, first + 3)), cut(13, sample("C", 8, 0))] : [],
    ],
    expected({ rows, time }) {
      const kept = new Map();
      for (const r of rows("SampleRow")) if (Date.parse(time) - Date.parse(r.at) < 240000 && (kept.get(r.meter)?.tick ?? -1) < r.tick)
        kept.set(r.meter, r);
      return { report: [...kept.values()].map(r => entity("Meter", r.meter, { tick: r.tick, amount: r.amount })) };
    },
    proof: { question: "Select the new record at the first incorrect revision. Identify the operation and the incorrect amount before you change the rule.",
      index: lag ? 2 : 1, key: prefix + "A" + (lag ? 2 : 1), debug: { operation: "chosen", amount: first } },
  };
}

function circuits(prefix, split, later) {
  const device = (id, fault) => change("DeviceRow", prefix + id, { tag: prefix + id, fault });
  const wire = (a, b, remove = false) => change("WireRow", prefix + a + "-" + b, remove ? undefined : { load: prefix + a, supply: prefix + b });
  const { program, rows, node, edge } = projection("grid", ["DeviceRow", "WireRow"]);
  node("devices", rows("DeviceRow"), "Device", fields("", "tag", "fault"));
  edge("cables", rows("WireRow"), "Device", reference("load"), "Cable", "Device", reference("supply"));
  const end = split ? 5 : 4;
  return {
    title: "The power failure",
    letter: "Which devices have a path to a faulty supply? Which record removed the last path from " + prefix + "0 to " + prefix + end + "?",
    requirements: [
      "In grid, Cable points from a device to its supply. A fault of 1 means a failure. A fault of 0 means normal operation.",
      "In routes, read grid. Keep all Device nodes with tag and fault. Draw one Requires edge per ordered pair of different devices connected by one to four cables in this direction.",
      "In impact, read routes. Keep every Device with tag and fault. Draw one AtRisk edge from each device to each faulty supply it requires. Preserve the two graph results separately.",
      "Give the reason for the change. State whether these records prove that a device stopped. Compare your draft with the published graphs. Publish it here, restart Sattle, verify the graphs and restore the previous version.",
    ],
    sources: { DeviceRow: { tag: "Text", fault: "Integer" }, WireRow: { load: "Text", supply: "Text" } },
    types: { Device: { fault: "Integer" } }, links: { Cable: ["Device", "Device"], Requires: ["Device", "Device"], AtRisk: ["Device", "Device"] },
    ports: { grid: ["DeviceRow", "WireRow"], routes: ["grid"], impact: ["routes"] }, fixed: { grid: program },
    cuts: [
      cut(0, ...Array.from({ length: 8 }, (_, i) => device(i, 0)), wire(0, 1), wire(0, 2), wire(1, 3), wire(2, 3),
        wire(3, 4), wire(4, 5), wire(5, 6), wire(6, 7), wire(2, 0)),
      cut(1, device(end, 1), device(6, 1)),
      cut(2, wire(split ? 2 : 1, 3, true)),
      cut(3, wire(split ? 1 : 2, 3, true)),
      cut(4, device(6, 0), wire(0, 3)),
      cut(5, device(end, 0), wire(7, 0)),
      ...later ? [cut(6, device(7, 1), device(1, 1), wire(4, 1)), cut(7, wire(4, 1, true), wire(6, 7, true))] : [],
    ],
    expected({ rows }) {
      const nodes = rows("DeviceRow").map(d => entity("Device", d.tag, { fault: d.fault }));
      const links = rows("WireRow"), routes = [...nodes], impact = [...nodes];
      for (const origin of nodes) {
        let reached = new Set([origin.tag]);
        for (let i = 0; i < 4; i++)
          reached = new Set([...reached, ...links.filter(w => reached.has(w.load)).map(w => w.supply)]);
        for (const target of nodes) if (target !== origin && reached.has(target.tag)) {
          const from = "Device/" + origin.tag, to = "Device/" + target.tag;
          routes.push(relation("Requires", from, to));
          if (target.properties.fault) impact.push(relation("AtRisk", from, to));
        }
      }
      return {
        grid: [...nodes, ...links.map(w => relation("Cable", "Device/" + w.load, "Device/" + w.supply))],
        routes, impact,
      };
    },
    proof: { question: "Select the withdrawal that removed the last path. Did the device stop?",
      index: 3, key: prefix + (split ? 1 : 2) + "-3", missing: "A report of the device stopping", choices: ["A report of a cable removal", "A report of the device stopping", "A report of a supply failure"], publish: true },
  };
}

export function assessment(number, visit, hidden) {
  if (visit === "before" && number === 0) return baseline(hidden);
  if (visit !== "after" && visit !== "later") throw new Error("Select an assessment.");
  const later = visit === "later";
  const i = (later ? 2 : 0) + Number(hidden);
  const prefix = ["K", "P", "Q", "T"][i];
  if (number === 0) return stores(prefix, [5, 9, 12, 16][i], [7, 3, 20, 18][i], later);
  if (number === 1) return meters(prefix, [8, 11, 6, 1][i], [3, 10, 9, 2][i], !hidden, later);
  if (number === 2) return circuits(prefix, !hidden, later);
  throw new Error("Select a problem.");
}
