import { change, cut, entity, fields, call, literal, projection, reference, relation } from "./exercise.mjs";

const atom = (n, symbol) => change("AtomRow", "a" + n, symbol && { tag: "a" + n, rank: n, symbol });
const bond = (from, to, remove = false) => change("BondRow", from + "/" + to, remove ? undefined : { left: "a" + from, right: "a" + to });
const atomFields = { rank: "Integer", symbol: "Text" };
const atomProps = prefix => fields(prefix, "tag", "rank", "symbol");
const equal = (a, b) => call("==", reference(a), literal(b));
const oxygen = name => equal(name + ".symbol", "O");
const byTag = a => entity("Atom", a.tag, a);
const symbolOrder = ["C", "H", "O"];

function contents(number, hidden) {
  const a = hidden ? 30 : 0;
  const item = (n, symbol) => atom(n + a, symbol);
  const link = (l, r, remove) => hidden ? bond(a + r, a + l, remove) : bond(l, r, remove);
  if (number < 3) return [
    cut(0, item(1, "O"), item(2, "H"), item(3, "O"), item(4, "C")),
    cut(1, item(1, "O18"), item(4, "C"), item(5, hidden ? "18O" : "N")),
    cut(2, item(2, "O"), item(6, hidden ? "N" : "Xe")),
    cut(3, item(3), item(4, hidden ? "H" : "O")),
    cut(4, item(3, "C"), item(6)),
  ];
  if (number === 3) return [
    cut(0, item(1, "O"), item(2, "O"), item(3, "O"), item(4, "H"), link(1, 2), link(2, 3), link(4, 3), link(1, 4)),
    cut(1, item(hidden ? 2 : 1, "O18")),
    cut(2, item(4, "O"), item(3, "C")),
    cut(3, link(1, 2, true), item(2, "O"), item(1, "O")),
  ];
  if (hidden && number === 5) return [
    cut(0, ...[..."CHOCHOCHO"].map((symbol, index) => item(index + 1, symbol)),
      ...Array.from({length:8}, (_, i) => link(i + 1, i + 2))),
    cut(1, link(4, 5, true)),
    cut(2, link(1, 2, true), link(4, 5)),
  ];
  const third = hidden ? 4 : 7;
  return [
    cut(0, item(1, "O"), item(2, "H"), item(3, "H"), item(4, "C"), item(5, "O"), item(6, "O"), item(7, "H"),
      link(1, 2), link(3, 1), link(4, 5), link(6, 4), link(6, 7)),
    cut(1, link(1, third), link(6, 7, true)),
    cut(2, link(1, third, true), link(4, 5, true), link(7, 5), item(8, "H"), link(8, 5)),
    cut(3, link(3, 1, true), item(8, hidden ? "C" : "H")),
    cut(4, item(5, "C"), link(3, 6)),
  ];
}

function result(number, { rows }, symbol = "O") {
  const atoms = rows("AtomRow");
  if (number === 0) return { bench: atoms.map(byTag), register: atoms.map(byTag) };
  if (number === 1) return { oxygen: atoms.filter(a => a.symbol === symbol).map(byTag) };
  if (number === 2) return { weights: atoms.map(a => entity("Atom", a.tag, { ...a, mass: ({ H: 1, C: 12, N: 14, O: 16 })[a.symbol] ?? 0 })) };
  const bonds = rows("BondRow");
  if (number === 3) {
    const selected = atoms.filter(a => a.symbol === "O").map(byTag);
    const keep = tag => selected.some(a => a.tag === tag);
    return { bonds: [...selected, ...bonds.filter(b => keep(b.left) && keep(b.right)).map(b => relation("Bond", "Atom/" + b.left, "Atom/" + b.right))] };
  }
  const neighbors = new Map(atoms.map(a => [a.tag, []]));
  for (const b of bonds) {
    neighbors.get(b.left).push(b.right);
    neighbors.get(b.right).push(b.left);
  }
  if (number === 4) {
    const water = [], parts = new Set();
    for (const a of atoms) {
      const around = neighbors.get(a.tag);
      if (a.symbol !== "O" || around.length !== 2 || around.some(t => atoms.find(atom => atom.tag === t).symbol !== "H")) continue;
      water.push(entity("Water", a.tag));
      for (const t of [a.tag, ...around]) {
        parts.add(t);
        water.push(relation("Contains", "Water/" + a.tag, "Atom/" + t));
      }
    }
    return { water: [...water, ...atoms.filter(a => parts.has(a.tag)).map(byTag)] };
  }
  const molecules = [], seen = new Set();
  for (const a of atoms) {
    if (seen.has(a.tag)) continue;
    const group = new Set([a.tag]);
    for (const tag of group) {
      seen.add(tag);
      for (const next of neighbors.get(tag)) group.add(next);
    }
    const members = atoms.filter(a => group.has(a.tag)).sort((a, b) => a.rank - b.rank);
    const formula = symbolOrder.map(symbol => {
      const count = members.filter(b => b.symbol === symbol).length;
      return count ? symbol + (count === 1 ? "" : count) : "";
    }).join("");
    molecules.push(entity("Molecule", members[0].tag, { formula }));
  }
  return { molecules };
}

function start() {
  const input = projection("tray", ["CrateRow"]);
  input.node("unload", input.rows("CrateRow"), "Crate", fields("", "tag", "contents"));
  input.program.rules = [{ name: "unload", accept: ["create", "delete"], update: ["contents"] }];
  const view = projection("copy", ["tray"]);
  const crates = view.match("read", "tray", "Crate", "crate");
  const copied = view.project("fields", crates, { tag: reference("crate.tag"), contents: reference("crate.tag"), identifier: call("id", reference("crate")) });
  view.node("write", copied, "Crate", fields("", "tag", "contents"));
  const crate = (tag, contents) => change("CrateRow", tag, contents && { tag, contents });
  return {
    sender: "Ada, the laboratory assistant", title: "What is in the crates?",
    letter: "Two crates came from the island. The shipping register gives the name of each crate twice. I need to know what is inside.",
    prediction: "If the crew replaces the blankets with tools, what will the register show?",
    steps: [
      "Open a crate. Compare what you see with the entry in the shipping register.",
      "The name on a crate is its tag. The tag stays the same when the contents change. Check the other crate.",
      "Select the field to copy into the contents column. Watch the register change for both crates.",
      "Move the clock to 06:01. The crew put tools in the North crate. Check the new entry. Go back to see the old entry.",
      "Open the rule. Sattle reads one record for each crate. The tray graph has one item per tag. The copy projection reads that graph and makes the register.",
      "Select fields. It chooses the values for each column. In GKQL, ref tells Sattle which field to read. Open Debug to follow one row from read to write.",
      "In tray, open Program. The unload rule permits a new crate, a change of contents or a removal. At 06:02 the crew removes the North crate. The register must remove its entry.",
    ],
    sources: { CrateRow: { tag: "Text", contents: "Text" } }, types: { Crate: { contents: "Text" } }, model: true,
    ports: { tray: ["CrateRow"], copy: ["tray"] }, initial: { tray: input.program, copy: view.program },
    cuts: [cut(0, crate("North", "blankets"), crate("South", "boots")), cut(1, crate("North", "tools"), crate("South", "boots")), cut(2, crate("North"))],
    expected: ({ rows }) => {
      const copies = rows("CrateRow").map(c => entity("Crate", c.tag, c));
      return { tray: copies, copy: copies };
    },
  };
}

function demonstration(number) {
  if (!number) return start();
  const source = projection("tray", ["BeadRow", "ThreadRow"]);
  source.node("beads", source.rows("BeadRow"), "Bead", fields("", "tag", "color", "rank"));
  source.edge("threads", source.rows("ThreadRow"), "Bead", reference("left"), "Thread", "Bead", reference("right"));
  const bead = (rank, color) => change("BeadRow", "b" + rank, { tag: "b" + rank, rank, color });
  const thread = (l, r, remove) => change("ThreadRow", l + "-" + r, remove ? undefined : { left: "b" + l, right: "b" + r });
  const { program, match, pair, project, where, summarize, join, add, node, edge } = projection("trial", ["tray"]);
  const all = match("beads", "tray", "Bead");
  const blue = name => equal(name + ".color", "blue");
  const base = {
    title: "The practice tray", sender: "Ada, the laboratory assistant",
    sources: { BeadRow: { tag: "Text", color: "Text", rank: "Integer" }, ThreadRow: { left: "Text", right: "Text" } },
    types: { Bead: { color: "Text", rank: "Integer", mass: "Integer?" }, Bundle: { formula: "Text" } },
    links: { Thread: ["Bead", "Bead"] }, ports: { tray: ["BeadRow", "ThreadRow"], trial: ["tray"] },
    fixed: { tray: source.program }, initial: { trial: program },
    cuts: [cut(0, bead(1, "blue"), bead(2, "gold"), bead(3, "blue"), thread(1, 2), thread(3, 1)),
      cut(1, bead(3, number === 1 ? "blue2" : "gold"), thread(1, 2, true))],
  };
  if (number === 1) {
    program.parameters.push({ name: "color", kind: "Text", default: "blue" });
    const words = add("names", "extend", { columns: { nameText: call("lower", call("trim", reference("a.color"))) } }, all);
    const keep = where("keep", words, call("startswith", reference("nameText"), { param: "color" }));
    node("write", keep, "Bead", fields("a.", "tag", "color", "rank"));
    return {
      ...base, letter: "Keep only beads with the color blue. A code can start with blue and still have a different meaning.",
      prediction: "Will the rule keep blue2 at the next revision?",
      steps: [
        "Select Program. The parameter color has a default value of blue. A parameter lets you change the value without changing an operation.",
        "Select names. Use trim to remove spaces at the ends. Use lower to change Blue to blue. Select Debug to inspect nameText.",
        "Select keep. The where operation keeps a row when its condition is true. Compare startswith with endswith and contains on blue2. Set the function to == for an exact match.",
        "Open GKQL. Find the wire from names to keep. An operation needs both its settings and a wire from the previous operation. Try != or not to see the other beads. Undo the change.",
      ],
      expected: ({ rows }) => ({ trial: rows("BeadRow").filter(b => b.color === "blue").map(b => entity("Bead", b.tag, b)) }),
    };
  }
  if (number === 2) {
    const table = add("prices", "values", { values: { columns: { hue: "Text", number: "Text" }, rows: [
      { hue: "blue", number: "3" }, { hue: "gold", number: "?" },
    ] } });
    const named = project("names", all, fields("a.", "tag", "color", "rank"));
    const both = join("lookup", named, table, "color", "hue");
    const parsed = call("toint", reference("number"));
    const units = add("units", "extend", { columns: { known: call("isnotnull", parsed), amount: call("coalesce", parsed, literal(1)) } }, both);
    const mass = add("mass", "extend", { columns: { mass: call("*", reference("amount"), literal(2)) } }, units);
    node("write", mass, "Bead", fields("", "tag", "rank", "color", "mass"));
    return {
      ...base, letter: "Each unit has a mass of two grams. Use zero grams for a missing number.",
      prediction: "What mass does the current rule give a gold bead?",
      steps: [
        "Select prices. The values operation makes a table. lookup joins rows where color equals hue. If the right table lacks a color, that bead has no result.",
        "Select units. extend keeps the old columns and adds new ones. toint reads a whole number from text. A question mark gives no value. Check known in Debug.",
        "Change the second argument of coalesce from 1 to 0. Compare gold and blue. In mass, multiply the number of units by two.",
        "Try an extra column in mass. Divide todecimal(amount) by 2 and use round with 1 decimal place. Undo the trial. Use iff for a choice between two values in the case.",
      ],
      expected: ({ rows }) => ({ trial: rows("BeadRow").map(b => entity("Bead", b.tag, { ...b, mass: b.color === "blue" ? 6 : 0 })) }),
    };
  }
  if (number === 3) {
    node("keep", all, "Bead", fields("a.", "tag", "rank", "color"));
    const links = pair("thread", "tray", "Bead", "Thread", "Bead");
    const same = where("test", links, call("or", blue("a"), blue("b")));
    edge("draw", same, "Bead", reference("a.tag"), "Thread", "Bead", reference("b.tag"));
    return {
      ...base, letter: "Keep all beads. Draw a thread only if both ends are blue.",
      prediction: "Which thread will remain if both ends must be blue?",
      steps: [
        "Select thread. The pattern uses a for the start of a thread and b for its end. Select one Thread in the result. Follow its two ends. The order matters.",
        "In test, or accepts either blue end. Change or to and. Inspect the row that reaches draw. Select the next revision.",
        "In draw, the two node identities specify the ends of the edge. They do not create the beads. The separate keep operation creates them.",
      ],
      expected: ({ rows }, i) => ({ trial: [...rows("BeadRow").map(b => entity("Bead", b.tag, b)), ...i ? [] : [relation("Thread", "Bead/b3", "Bead/b1")]] }),
    };
  }
  const walk = add("path", "traverse", { graph: "tray", traverse: { edge: "Thread", from: "a", to: "b", direction: "either", min: number === 4 ? 1 : 0, max: 1 } }, all);
  if (number === 4) {
    const counts = summarize("sizes", walk, { center: reference("a.tag") }, { total: call("count"), colors: call("count_distinct", reference("b.color")) });
    const single = where("single", counts, equal("total", 2));
    const details = project("details", all, fields("a.", "tag", "color", "rank"));
    node("write", join("select", single, details, "center", "tag"), "Bead", fields("", "tag", "color", "rank"));
    return {
      ...base, letter: "Which beads have exactly one neighbor? Give me the original bead details.",
      prediction: "Which bead has two neighbors before the thread breaks?",
      steps: [
        "Select path. traverse can follow a thread in either direction. A minimum and maximum of 1 find only immediate neighbors.",
        "In Debug, compare the rows before and after sizes. summarize gives one row per center. count counts neighbors. count_distinct counts different color colors.",
        "In single, change the condition to exactly one neighbor. Select select. The join needs two wires. Its left port gets the count. Its right port gets the bead details.",
        "The join keeps both columns, center and tag. Give the two inputs different column names. In the case, countif can count only the neighbors with a given symbol.",
      ],
      expected: ({ rows }, i) => ({ trial: rows("BeadRow").filter(b => b.rank !== (i ? 2 : 1)).map(b => entity("Bead", b.tag, b)) }),
    };
  }
  const groups = summarize("groups", walk, { start: reference("a.tag") }, { tag: call("arg_min", reference("b.rank"), reference("b.tag")),
    blue: call("countif", blue("b")), gold: call("countif", equal("b.color", "gold")) });
  const part = (name, code) => call("iff", equal(name, 0), literal(""), call("iff", equal(name, 1), literal(code), literal(code + "2")));
  node("write", groups, "Bundle", { tag: reference("tag"), formula: call("concat", part("blue", "B"), part("gold", "G")) });
  return {
    ...base, letter: "Name each connected group by its lowest rank. Write B for blue and G for gold. Show a count only for two beads of one color.",
    prediction: "Can the last bead reach the second bead in one step?",
    steps: [
      "Select path. A minimum of 0 includes the starting bead. Set the maximum to 2 so each start can reach every bead in its group.",
      "In groups, arg_min takes the tag from the row with the smallest rank. All starting points in one group now give the same tag.",
      "In write, iff chooses the empty text for zero, the letter for one and the letter with 2 for two. concat puts the parts in order.",
      "Select the second revision. Find the bead with no threads. A zero-length path gives it its own group. Use this idea with new symbols in your own program.",
    ],
    expected: (_, i) => ({ trial: i ? [entity("Bundle", "b1", { formula: "BG" }), entity("Bundle", "b2", { formula: "G" })] :
      [entity("Bundle", "b1", { formula: "B2G" })] }),
  };
}

const tasks = [
  {
    title: "The lab bench", sender: "Ada, the laboratory assistant", graph: "register", required: ["rows", "graph-match", "project", "nodes"],
    letter: "Each ball represents an atom. The large letter is its symbol. The small code below it is its tag. Can you put the missing symbols in the register?",
    requirements: [
      "Connect AtomRow to bench. Each Atom has tag and symbol of type Text and rank of type Integer. Use the tag for the identity in atom.",
      "Read bench in register. Copy each Atom with its tag, rank and symbol. A correction must keep the same identity.",
    ],
    steps: [
      "Select Write your rule. In Model, find Atom. Select Add field. Enter symbol as the field name and keep Text as the type.",
      "Open bench. Select atoms. Find the properties of the Atom node. Add the symbol property. Read it from the symbol column. Check the card in the middle of the bench.",
      "Open register. Select fields. The name a refers to the atom on the bench. Add a column named symbol and read a.symbol. Then select copy. Add the symbol property and read the symbol column.",
      "Advance the clock. The first atom gets a new symbol. Check its tag before and after the change. If its tag changes, check the field that gives the identity.",
    ],
    debrief: "The tags stay the same when a symbol changes. The next mark uses the exact symbol O.",
  },
  {
    title: "Keep the oxygen", sender: "Eli, the chemist", graph: "oxygen", required: ["where"], parameter: { initial: "O", alternate: "H" },
    letter: "Which atoms have the exact symbol O? O18 has a different mark.",
    requirements: ["In oxygen, keep only the Atom nodes with symbol O in bench. Keep their tag, rank and symbol. Use a Text parameter with O as its default. When the parameter changes to H, select only H."],
    steps: [
      "Select Program. Add a Text parameter. Set its default to O. Select atoms and add where after it.",
      "Compare a.symbol with the parameter. Connect the result to copy. Use the list of input operations to change a wire.",
      "Check the second revision. If an isotope remains, inspect the condition in Debug. A match at the start of the word can admit a longer symbol.",
    ],
    debrief: "The correction to O18 removed a match. The scale also needs a rule for symbols outside its table.",
  },
  {
    title: "Weigh the atoms", sender: "Eli, the chemist", graph: "weights", required: ["values", "extend"],
    letter: "The scale has a table of masses. How much does each mark weigh?",
    requirements: [
      "In weights, keep every Atom in bench with its original properties and mass. Use 1 for H, 12 for C, 14 for N and 16 for O. Use 0 for every other symbol.",
      "Read the supplied mass table. Add the calculated field to each row. Keep the original symbol, even when its mass is zero.",
    ],
    steps: [
      "Read prices. Its only row gives four masses. The lookup operation joins that row to every atom by a common number.",
      "Select lookup. Add extend with a column named mass. Use iff to choose a mass when symbol equals a known symbol. Give the last alternative a value of zero.",
      "Write one Atom with tag, rank, symbol and mass. Select O18. If it disappears or has mass 16, check your last choice and the exact match.",
    ],
    debrief: "An unknown symbol still has a place in the register. Next, check the lines between the marks.",
  },
  {
    title: "Keep the bonds", sender: "Eli, the chemist", graph: "bonds", required: ["graph-match", "edges"],
    letter: "Which bonds connect two oxygen atoms?",
    requirements: ["In bonds, keep every Atom in bench with the exact symbol O. Keep all three fields. Draw only the original Bond edges with two such ends. Keep the original direction."],
    steps: [
      "Use one branch for the oxygen nodes. A second graph-match must read two Atom nodes and the Bond between them.",
      "Check both symbols before the edges operation. Give each end its own atom identity and use the corresponding tag.",
      "Change the time. Inspect an atom with a corrected symbol. If the bond remains, check the references at both ends.",
    ],
    debrief: "A bond can disappear when one symbol changes. Now the number and the kinds of neighbors both matter.",
  },
  {
    title: "Make water", sender: "Eli, the chemist", graph: "water", required: ["summarize", "join"],
    letter: "Which O marks have exactly two bonds, both to H? This is the complete rule for the water mark.",
    requirements: [
      "In water, create one Water for each match. Use the oxygen tag. Include those three Atom nodes with their original properties and draw Contains from Water to each Atom.",
      "Read Bond in either direction. Each pair has at most one bond. A third neighbor invalidates the group. One atom can belong to two groups.",
    ],
    steps: [
      "Start with O. Traverse one step in either direction. In summarize, use the oxygen tag as key. Count all neighbors and separately count the H neighbors.",
      "Keep two matches in both counts. Write Water. In a second branch use zero to one step to include the oxygen itself. Keep the center and the properties of each member.",
      "Join the accepted centers to the members. Make the Atom nodes and Contains edges. If the oxygen is missing, check the minimum in the second branch.",
    ],
    debrief: "An extra bond removed a water mark. Rebuild the complete pattern to find the crate.",
  },
  {
    title: "Name each molecule", sender: "Ada, the laboratory assistant", graph: "molecules", required: ["traverse"],
    letter: "The mark broke into pieces. What formula does each connected group give?",
    requirements: [
      "In molecules, make one Molecule per connected group in bench. Include a single atom. Use the tag of the lowest rank. Read Bond in either direction. No group needs more than eight steps.",
      "Set formula in the order C, H, O. Omit absent symbols and a count of one. Each group has at most three atoms of each symbol.",
    ],
    steps: [
      "Start at each Atom. Include the start and all atoms you can reach in either direction. Keep the start tag as a group key.",
      "Take the tag of the lowest rank. Count each symbol. Combine the three parts of the formula. Compare the group before and after a bond breaks.",
      "If a piece has no label, check the minimum path length. If results conflict, check that each start in a group can reach the same atoms.",
    ],
    debrief: "The register identifies the pattern H2O and CHO2 at the first revision. It belongs to crate C24. Two boats brought its passengers.",
  },
];

export function laboratory(number, example, hidden) {
  if (example) return demonstration(number);
  const task = tasks[number];
  const sources = { AtomRow: { tag: "Text", ...atomFields } };
  const types = { Atom: { ...atomFields } }, links = {};
  if (number === 2) types.Atom.mass = "Integer?";
  if (number >= 3) {
    sources.BondRow = { left: "Text", right: "Text" };
    links.Bond = ["Atom", "Atom"];
  }
  if (number === 4) { types.Water = {}; links.Contains = ["Water", "Atom"]; }
  if (number === 5) types.Molecule = { formula: "Text" };
  const input = projection("bench", Object.keys(sources));
  const start = input.rows("AtomRow");
  input.node("atoms", start, "Atom", atomProps(""));
  if (number >= 3) input.edge("connections", input.rows("BondRow"), "Atom", reference("left"), "Bond", "Atom", reference("right"));
  const initial = {}, fixed = {};
  if (number === 0) {
    initial.bench = input.program;
    delete initial.bench.verbs.at(-1).target.nodes[0].props.symbol;
  } else fixed.bench = input.program;
  if (number < 5) {
    const { program, add, match, where, node, project, join } = projection(task.graph, ["bench"]);
    const atoms = match("atoms", "bench", "Atom");
    if (number === 0) {
      const selected = project("fields", atoms, fields("a.", "tag", "rank"));
      node("copy", selected, "Atom", fields("", "tag", "rank"));
    }
    if (number === 1) node("copy", atoms, "Atom", atomProps("a."));
    if (number === 2) {
      const table = add("prices", "values", { values: { columns: { row: "Integer", H: "Integer", C: "Integer", N: "Integer", O: "Integer" },
        rows: [{ row: 1, H: 1, C: 12, N: 14, O: 16 }] } });
      join("lookup", project("fields", atoms, { ...atomProps("a."), priceList: literal(1) }), table, "priceList", "row");
    }
    if (number >= 3) {
      const kept = where("oxygen", atoms, oxygen("a"));
      if (number === 3) node("selected", kept, "Atom", atomProps("a."));
    }
    initial[task.graph] = program;
  }
  return {
    ...task, sources, types, links, fixed, initial, model: number === 0,
    ports: { bench: Object.keys(sources), [task.graph]: ["bench"] },
    cuts: contents(number, hidden), expected: (state, index, target) => result(number, state, target),
  };
}
