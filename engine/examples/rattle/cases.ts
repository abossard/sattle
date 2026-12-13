export type Case = {
  title: string; letter: string; operation: string; field: string; options: (string | number)[];
  start: string | number; setting: string; hint: string; evidence: string[];
};

export const cases: Case[] = [
  {
    title: "The lab bench", letter: "The teacher lost the register. Can you copy every Atom with its tag, rank and symbol?",
    operation: "fields", field: "columns.symbol.ref", options: ["a.symbol", "a.tag"], start: "a.tag",
    setting: "Column for symbol", hint: "The tag identifies the atom. The symbol identifies the element.", evidence: ["Atom"],
  },
  {
    title: "Keep the oxygen", letter: "Which atoms have the exact symbol O? Keep their original fields.",
    operation: "oxygen", field: "condition.fn", options: ["startswith", "==", "!="], start: "startswith",
    setting: "Test for O", hint: "A new isotope can have a longer symbol.", evidence: ["Atom"],
  },
  {
    title: "Weigh the atoms", letter: "What is the mass of each Atom? Use 1 for H, 12 for C, 14 for N and 16 for O. Give other symbols a mass of zero.",
    operation: "fields", field: "columns.mass.args.2.args.2.args.2.args.2.lit", options: [1, 16, 0], start: 1,
    setting: "Mass for an unknown symbol", hint: "The final alternative of the nested iff sets the mass of an unknown element.", evidence: ["Atom"],
  },
  {
    title: "Keep the bonds", letter: "Which bonds connect two oxygen atoms? Keep all atoms with symbol O and the Bond edges between them.",
    operation: "both", field: "condition.fn", options: ["and", "or"], start: "or",
    setting: "How to combine the two tests", hint: "Check the symbol at each end of the edge.", evidence: ["Atom", "Bond"],
  },
  {
    title: "Make water", letter: "Which oxygen atoms have exactly two bonds, both to hydrogen? Name each Water by its oxygen tag. Include all three atoms and their Contains edges.",
    operation: "water", field: "condition.args.1.fn", options: [">=", "==", "<"], start: ">=",
    setting: "Compare the number of bonds with 2", hint: "Count all neighbors as well as the hydrogen neighbors.", evidence: ["Bond"],
  },
  {
    title: "Name each molecule", letter: "What is the formula for each connected group? Name the Molecule by the smallest tag. Use C, H, N, O, O18 and S in that order. Omit a count of one.",
    operation: "connected", field: "traverse.direction", options: ["out", "in", "either"], start: "out",
    setting: "Direction of the bond path", hint: "Start at each atom. A bond connects its ends in both directions.", evidence: ["Atom", "Bond"],
  },
  {
    title: "Two of each", letter: "Which animals can board? For each species, take the smallest tag of each sex present. A lower rank has a smaller tag.",
    operation: "pair", field: "aggregates.tag.fn aggregates.rank.fn", options: ["arg_min", "arg_max"], start: "arg_max",
    setting: "Which rank supplies the row", hint: "Each selected animal must supply both the tag and the rank.", evidence: ["Animal"],
  },
  {
    title: "The census", letter: "How many animals of each sex live in each species? Keep each Animal and a Member edge from its Species. Include total, females and males.",
    operation: "census", field: "aggregates.females.args.0.args.1.lit", options: ["M", "F"], start: "M",
    setting: "Value for female", hint: "Each countif tests one sex. F identifies a female.", evidence: ["Animal"],
  },
  {
    title: "Two ships", letter: "How does the census change when the vet reports duplicate tags? Count each pair linked by SameAs once. Use the smaller tag.",
    operation: "aliases", field: "traverse.direction", options: ["out", "either", "in"], start: "out",
    setting: "Direction of SameAs", hint: "Find each report and all its aliases before you remove duplicate rows.", evidence: ["Report", "SameAs"],
  },
  {
    title: "Who eats whom", letter: "Which food sources does each species need? Keep each Species and make one DependsOn edge for each path of one to eight Eats edges.",
    operation: "food", field: "traverse.max", options: [1, 2, 8], start: 1,
    setting: "Maximum number of steps", hint: "A path can include several species. Multiple paths to the same food give one edge.", evidence: ["Eats"],
  },
  {
    title: "The last loan", letter: "Which status should the library show for each Book? The last event time wins. A loan can arrive late.",
    operation: "latest", field: "aggregates.status.fn", options: ["arg_max", "arg_min"], start: "arg_min",
    setting: "Which tick supplies the status", hint: "Use the tick of the loan. Receipt order can differ from tick order.", evidence: ["Loan"],
  },
  {
    title: "The hive scales", letter: "How many grams did each hive gain in the first closed hour? Subtract the first weight from the last weight.",
    operation: "gains", field: "target.nodes.0.props.gain.fn", options: ["+", "-", "*"], start: "+",
    setting: "Operation on last and first weight", hint: "The scale reports the total weight. A correction can change the last weight.", evidence: ["Weight"],
  },
  {
    title: "The lighthouse", letter: "Which signal should the keeper show? Start calm. Set storm after three successive minutes above 60. Set calm after three below 40. Keep the state between changes.",
    operation: "classify", field: "columns.storm.fn", options: ["and", "or"], start: "or",
    setting: "How to combine three wind tests", hint: "The two joins give three readings. One gust cannot cause a storm.", evidence: ["Wind"],
  },
  {
    title: "The silent hive", letter: "Complete case 11 first. Is the scale reporting? At five minutes without a reading, change Reported to No data. Keep the gain for the last closed hour.",
    operation: "scales", field: "target.nodes.0.props.status.args.0.fn", options: [">", "<", ">="], start: ">",
    setting: "Compare the gap with 5 minutes", hint: "A weight that stays the same is a reading. Compare the last tick with the clock.", evidence: ["Weight", "Clock"],
  },
  {
    title: "The post route", letter: "How many letters travel between each pair of streets? Use the current addresses in town. Draw Writes from sender street to receiver street.",
    operation: "totals", field: "aggregates.total", options: ["count_distinct", "count"], start: "count_distinct",
    setting: "How to count letters", hint: "Two senders can write to the same recipient.", evidence: ["Resident", "Letter"],
  },
  {
    title: "The ark's answer", letter: "Complete case 7 first. Which species have fewer than two animals? Show these species, their predators and the Eats edges to them.",
    operation: "risk", field: "condition.fn", options: ["<=", "<", "=="], start: "<=",
    setting: "Compare the count with 2", hint: "Two animals are sufficient. Check the census again after an arrival.", evidence: ["Animal", "Eats"],
  },
  {
    title: "The rattling railway", letter: "Which station causes each alarm? Follow Track for zero to 16 steps. Show the worst signal amount and its station tag as blame. Use an empty tag when the amount is zero.",
    operation: "routes", field: "traverse.max", options: [1, 8, 16], start: 1,
    setting: "Maximum number of tracks", hint: "Include the station itself. A closed track can remove a distant cause.", evidence: ["Station", "Track"],
  },
];

export function edit(program: { verbs: { id: string }[] }, item: Case, choice: string | number) {
  const verb = program.verbs.find((v: { id: string }) => v.id === item.operation);
  for (const path of item.field.split(" ")) {
    const steps = path.split(".");
    const key = steps.pop()!;
    const parent = steps.reduce<unknown>((object, name) => (object as Record<string, unknown> | undefined)?.[name], verb);
    if (!parent || typeof parent !== "object" || !(key in parent)) throw new Error("The operation changed. Edit it in the projection editor.");
    (parent as Record<string, unknown>)[key] = choice === "count_distinct" ? { fn: choice, args: [{ ref: "rightTag" }] }
      : choice === "count" ? { fn: choice } : choice;
  }
  return JSON.stringify(program, null, 2) + "\n";
}
