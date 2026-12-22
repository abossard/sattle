import { change, cut, entity, fields, call, literal, projection, reference, relation } from "./exercise.mjs";

export function harbor(hidden) {
  const animal = (rank, groupTag, sex = "F") => {
    const tag = (hidden ? "K" : "A") + String(rank).padStart(2, "0");
    return change("AnimalRow", tag, groupTag && { tag, rank, groupTag, sex });
  };
  const meal = (hunter, food, remove = false) =>
    change("MealRow", hunter + "/" + food, remove ? undefined : { hunter, food });
  const pond = ["Heron", "Perch", "Minnow", "Daphnia", "Algae"];
  const chain = ["Owl", "Kite", "Snake", "Frog", "Spider", "Hornet", "Wasp", "Ant", "Mite", "Yeast"];
  const species = [...pond, "Midge", "Bee", "Clover", ...chain];
  const first = hidden ? "Daphnia" : "Midge", last = hidden ? "Midge" : "Daphnia";
  const { program, rows, node, edge } = projection("harbor", ["AnimalRow", "MealRow"]);
  const list = rows("AnimalRow");
  node("animals", list, "Animal", fields("", "tag", "rank", "groupTag", "sex"));
  node("species", list, "Species", { tag: reference("groupTag") });
  edge("diet", rows("MealRow"), "Species", reference("hunter"), "Eats", "Species", reference("food"));
  return {
    sources: { AnimalRow: { tag: "Text", rank: "Integer", groupTag: "Text", sex: "Text" }, MealRow: { hunter: "Text", food: "Text" } },
    types: { Animal: { rank: "Integer", groupTag: "Text", sex: "Text" }, Species: { total: "Integer?", females: "Integer?", males: "Integer?" } },
    links: { Member: ["Species", "Animal"], Eats: ["Species", "Species"], DependsOn: ["Species", "Species"] },
    ports: { harbor: ["AnimalRow", "MealRow"] }, fixed: { harbor: program },
    cuts: [
      cut(0, ...species.flatMap((s, i) => [animal(i, s), ...s === "Bee" ? [] : [animal(i + 20, s, "M")]]),
        animal(52, "Perch"), animal(43, "Perch"), animal(60, "Heron", "M"),
        ...[pond, chain].flatMap(path => path.slice(1).map((s, i) => meal(path[i], s))),
        meal("Minnow", "Midge"), meal("Midge", "Algae"), meal("Hornet", "Bee"), meal("Bee", "Clover")),
      cut(1, animal(1), meal(first, "Algae", true)),
      cut(2, animal(hidden ? 65 : 61, "Bee", "M"), animal(52, "Perch", "M"), meal(last, "Algae", true)),
      cut(3, animal(21), meal("Midge", "Minnow"), meal("Minnow", "Daphnia", true)),
      cut(4, animal(43, "Heron", "M"), meal(last, "Algae"), meal("Midge", "Minnow", true)),
      cut(5, animal(62, hidden ? "Midge" : "Perch"), meal("Minnow", "Daphnia")),
    ],
    expected({ rows }) {
      const animals = rows("AnimalRow"), meals = rows("MealRow");
      const census = [], foods = [], boarding = [];
      for (const tag of new Set(animals.map(a => a.groupTag))) {
        const group = animals.filter(a => a.groupTag === tag).sort((a, b) => a.rank - b.rank);
        const females = group.filter(a => a.sex === "F").length;
        census.push(entity("Species", tag, { total: group.length, females, males: group.length - females }));
        for (const a of group) {
          const item = entity("Animal", a.tag, a);
          if (group.find(b => b.sex === a.sex) === a) boarding.push(item);
          census.push(item, relation("Member", "Species/" + tag, "Animal/" + a.tag));
        }
        foods.push(entity("Species", tag));
        const seen = new Set([tag]);
        let frontier = [tag];
        for (let depth = 1; depth <= 8 && frontier.length; depth++) {
          const next = [];
          for (const { hunter, food } of meals) if (frontier.includes(hunter) && !seen.has(food)) {
            foods.push(relation("DependsOn", "Species/" + tag, "Species/" + food));
            seen.add(food);
            next.push(food);
          }
          frontier = next;
        }
      }
      return { boarding, census, foods };
    },
  };
}

function practice(number) {
  const { program, match, pair, project, node, edge, summarize, add } = projection("trial", ["list"]);
  const source = projection("list", ["PetRow", "DietRow"]);
  source.node("pets", source.rows("PetRow"), "Pet", fields("", "tag", "rank", "species"));
  source.edge("diet", source.rows("DietRow"), "Pet", reference("hunter"), "Eats", "Pet", reference("food"));
  const pet = (tag, rank, species) => change("PetRow", tag, { tag, rank, species });
  const all = match("pets", "list", "Pet");
  const group = { species: reference("a.species") };
  const base = {
    sender: "Nell, the boat keeper", title: "A list for the crossing",
    sources: { PetRow: { tag: "Text", rank: "Integer", species: "Text" }, DietRow: { hunter: "Text", food: "Text" } },
    types: { Pet: { rank: "Integer", species: "Text" }, Count: { total: "Integer" } }, links: { Eats: ["Pet", "Pet"] },
    ports: { list: ["PetRow", "DietRow"], trial: ["list"] }, fixed: { list: source.program }, initial: { trial: program },
    cuts: [cut(0, pet("Bill", 2, "Fish"), pet("Finn", 7, "Fish"), pet("Pip", 5, "Bird"), pet("Gill", 6, "Flea"),
      change("DietRow", "a", { hunter: "Pip", food: "Bill" }), change("DietRow", "b", { hunter: "Bill", food: "Gill" })),
      cut(1, change("PetRow", "Finn"), pet("Bo", 1, "Fish"))],
  };
  if (number === 6) {
    const first = field => call("arg_max", reference("a.rank"), reference("a." + field));
    const picked = summarize("choose", all, group, { tag: first("tag"), rank: first("rank") });
    node("selected", picked, "Pet", fields("", "tag", "rank", "species"));
    return {
      ...base, letter: "Which pet has the lowest rank of each species? I need its name as well as its rank.",
      prediction: "If you change only the rank calculation, will the name still match?",
      steps: [
        "Select choose. A group has one key, species. The first argument of arg_max orders the pets. The second gets a value from the selected row.",
        "Change arg_max to arg_min for rank alone. Look at the result for Fish. Compare the tag and rank with the two fish in the list.",
        "Use the same order for tag and rank. Check both revisions. In the case, add sex to the group key so both sexes get a place.",
      ],
      expected: ({ rows }) => ({ trial: Object.values(Object.groupBy(rows("PetRow"), p => p.species))
        .map(group => group.sort((a, b) => a.rank - b.rank)[0]).map(p => entity("Pet", p.tag, p)) }),
    };
  }
  if (number === 7) {
    const counts = summarize("totals", all, group, {
      total: call("sum", reference("a.rank")), least: call("min", reference("a.rank")), greatest: call("max", reference("a.rank")),
      mean: call("avg", reference("a.rank")), middle: call("percentile", reference("a.rank"), literal(50)),
    });
    node("report", counts, "Count", { tag: reference("species"), total: reference("total") });
    return {
      ...base, letter: "Count the pets of each species. The register shows the sum of their ranks.",
      prediction: "How many Fish should the register show when a new fish replaces Finn?",
      steps: [
        "Inspect the Fish rows. Two pets with different ranks give two rows. A sum of the ranks answers a different question.",
        "Inspect totals in Debug. Compare the lowest and highest ranks with the mean and the 50th percentile. The nearest rank can differ from the mean.",
        "In totals, change sum to count. Remove its argument. Compare the two totals for Fish before and after the change.",
        "For a subtotal, use countif with a condition. Give each member its own edge so the reader can check the total. Use the original rows for the edges.",
      ],
      expected: ({ rows }) => ({ trial: Object.entries(Object.groupBy(rows("PetRow"), p => p.species)).map(([tag, g]) => entity("Count", tag, { total: g.length })) }),
    };
  }
  node("petsByTag", all, "Pet", fields("a.", "tag", "rank", "species"));
  base.types.Alert = { alarm: "Integer" };
  const danger = project("danger", all, { tag: reference("a.tag"), alarm: call("iff", call("==", reference("a.tag"), literal("Gill")), literal(1), literal(0)) });
  const links = project("links", pair("diet", "list", "Pet", "Eats", "Pet"), { hunter: reference("a.tag"), food: reference("b.tag") });
  const spread = add("spread", "fixpoint", { fixpoint: { key: "tag", value: "alarm", order: [0, 1], edges: { from: "hunter", to: "food" } } }, danger, links);
  node("alerts", spread, "Alert", fields("", "tag", "alarm"));
  const path = add("meals", "traverse", { graph: "list", traverse: { from: "a", to: "b", edge: "Eats", min: 1, max: 1, direction: "out" } }, all);
  edge("food", path, "Pet", reference("a.tag"), "Eats", "Pet", reference("b.tag"));
  return {
    ...base, letter: "Show the food up to two meals away. Here each arrow points from a pet to its food.",
    prediction: "Which new pair will appear if you follow one more arrow?",
    steps: [
      "Select Pip in the list. Follow Eats to Bill, then to Gill. Select Gill to see the incoming link.",
      "In meals, increase max to 2. Keep min at 1. Inspect the extra edge in the result. The list of direct meals stays the same.",
      "Gill has an alarm. Select spread. A fixpoint reads one value per pet on in and the meal pairs on edges. In the order 0, 1 the greater value moves from food to hunter until no value changes.",
      "In danger, move the alarm from Gill to Bill. Inspect each Alert. The alarm moves to Pip, but it cannot move back to Gill. Undo the change.",
      "Two routes to the same item give one result. A return to the start cannot add a pair when min is 1.",
    ],
    expected: ({ rows }) => ({ trial: [...rows("PetRow").map(p => entity("Pet", p.tag, p)),
      ...rows("PetRow").map(p => entity("Alert", p.tag, { alarm: Number(["Pip", "Bill", "Gill"].includes(p.tag)) })),
      ...[["Pip", "Bill"], ["Bill", "Gill"], ["Pip", "Gill"]].map(([a, b]) => relation("Eats", "Pet/" + a, "Pet/" + b))] }),
  };
}

export function passengers(number, example, hidden) {
  if (example) return practice(number);
  const base = harbor(hidden);
  const item = {
    6: {
      title: "Two of each", sender: "Nell, the boat keeper", graph: "boarding", required: ["arg_min"],
      letter: "Which animals can travel with the shipment? Each species has a place for one female and one male.",
      requirements: [
        "Read Animal in harbor. For each groupTag and sex, take the lowest rank present. F means female and M means male. If one sex is absent, leave its place empty.",
        "In boarding, keep only the selected Animal nodes. Keep tag, rank, groupTag and sex from the same animal.",
      ],
      steps: ["Combine the species and sex as the key. Compare the lowest rank in each group with the selected tag.", "When a passenger leaves, inspect the new row. If the tag belongs to the previous passenger, use the same order for all fields."],
      debrief: "The next eligible animal takes a free place. The count at the dock includes animals that did not board.",
    },
    7: {
      title: "The census", sender: "Sam, the keeper of the register", graph: "census", required: ["summarize", "edges"],
      letter: "How many animals of each species are at the dock? Let me check each total against the animals in the register.",
      requirements: [
        "In census, copy each Animal in harbor with all four properties. Use its groupTag for the Species tag. F means female and M means male.",
        "Give each Species the Integer counts total, females and males. Include a zero for an absent sex. Draw Member from the Species to each of its animals.",
      ],
      steps: ["Count the animals once by species. Use two conditions for the subtotals. Check that their sum equals the total.", "Use each original animal row to draw its membership. If a total changes, follow the edges to find the new or missing animal."],
      debrief: "The Bee count changed with the arrival. Keep this projection. The dispatcher needs it to check the train.",
    },
    9: {
      title: "Who eats whom", sender: "Lin, the keeper of the pond", graph: "foods", required: ["traverse"],
      letter: "What food does each species need? A single meal can hide a long path. Check the two routes to algae.",
      requirements: [
        "In foods, copy each Species tag in harbor. Omit counts. For every directed path of one to eight Eats edges, draw DependsOn from the first species to the last.",
        "Keep one edge for each distinct pair. Exclude a path back to the same species. When a path disappears, check the other paths before you remove a dependency.",
      ],
      steps: ["Follow meals from each species. Exclude the start. Limit the path to eight links.", "Select the link from Heron to Algae. Remove one path by advancing the time. If the result disappears, check the other branch."],
      debrief: "The hornet needs bees. The shipment contains hives. The label refers to inspection book H17. Find who borrowed it.",
    },
  }[number];
  return {
    ...base, ...item, ports: { ...base.ports, [item.graph]: ["harbor"] },
    expected: state => ({ [item.graph]: base.expected(state)[item.graph] }),
  };
}
