export type Case = {
  title: string; letter: string; operation: string; field: string;
  start: string | number; hint: string; evidence: string[];
};

export const cases: Case[] = [
  {
    title: "The lab bench", letter: "The teacher lost the register. Can you copy every Atom with its tag, rank and symbol?",
    operation: "fields", field: "columns.symbol.ref", start: "a.tag",
    hint: "The tag identifies the atom. The symbol identifies the element.", evidence: ["Atom"],
  },
  {
    title: "Keep the oxygen", letter: "Which atoms have the exact symbol O? Keep their original fields.",
    operation: "oxygen", field: "condition.fn", start: "startswith",
    hint: "A new isotope can have a longer symbol.", evidence: ["Atom"],
  },
  {
    title: "Weigh the atoms", letter: "What is the mass of each Atom? Use 1 for H, 12 for C, 14 for N and 16 for O. Give other symbols a mass of zero.",
    operation: "fields", field: "columns.mass.args.2.args.2.args.2.args.2.lit", start: 1,
    hint: "The final alternative of the nested iff sets the mass of an unknown element.", evidence: ["Atom"],
  },
  {
    title: "Keep the bonds", letter: "Which bonds connect two oxygen atoms? Keep all atoms with symbol O and the Bond edges between them.",
    operation: "both", field: "condition.fn", start: "or",
    hint: "Check the symbol at each end of the edge.", evidence: ["Atom", "Bond"],
  },
  {
    title: "Make water", letter: "Which oxygen atoms have exactly two bonds, both to hydrogen? Name each Water by its oxygen tag. Include all three atoms and their Contains edges.",
    operation: "water", field: "condition.args.1.fn", start: ">=",
    hint: "Count all neighbors as well as the hydrogen neighbors.", evidence: ["Bond"],
  },
  {
    title: "Name each molecule", letter: "What is the formula for each connected group? Name the Molecule by the smallest tag. Use C, H, N, O, O18 and S in that order. Omit a count of one.",
    operation: "connected", field: "traverse.direction", start: "out",
    hint: "Start at each atom. A bond connects its ends in both directions.", evidence: ["Atom", "Bond"],
  },
  {
    title: "Two of each", letter: "Which animals can board? For each species, take the smallest tag of each sex present. A lower rank has a smaller tag.",
    operation: "pair", field: "aggregates.tag.fn aggregates.rank.fn", start: "arg_max",
    hint: "Each selected animal must supply both the tag and the rank.", evidence: ["Animal"],
  },
  {
    title: "The census", letter: "How many animals of each sex live in each species? Keep each Animal and a Member edge from its Species. Include total, females and males.",
    operation: "census", field: "aggregates.females.args.0.args.1.lit", start: "M",
    hint: "Each countif tests one sex. F identifies a female.", evidence: ["Animal"],
  },
  {
    title: "Two ships", letter: "How does the census change when the vet reports duplicate tags? Count each pair linked by SameAs once. Use the smaller tag.",
    operation: "aliases", field: "traverse.direction", start: "out",
    hint: "Find each report and all its aliases before you remove duplicate rows.", evidence: ["Report", "SameAs"],
  },
  {
    title: "Who eats whom", letter: "Which food sources does each species need? Keep each Species and make one DependsOn edge for each path of one to eight Eats edges.",
    operation: "food", field: "traverse.max", start: 1,
    hint: "A path can include several species. Multiple paths to the same food give one edge.", evidence: ["Eats"],
  },
  {
    title: "The last loan", letter: "Which status should the library show for each Book? The last event time wins. A loan can arrive late.",
    operation: "latest", field: "aggregates.status.fn", start: "arg_min",
    hint: "Use the tick of the loan. Receipt order can differ from tick order.", evidence: ["Loan"],
  },
  {
    title: "The hive scales", letter: "How many grams did each hive gain in the first closed hour? Subtract the first weight from the last weight.",
    operation: "gains", field: "target.nodes.0.props.gain.fn", start: "+",
    hint: "The scale reports the total weight. A correction can change the last weight.", evidence: ["Weight"],
  },
  {
    title: "The lighthouse", letter: "Which signal should the keeper show? Start calm. Set storm after three successive minutes above 60. Set calm after three below 40. Keep the state between changes.",
    operation: "thresholds", field: "values.rows.0.required", start: 1,
    hint: "The fold counts successive high or low minutes. One gust cannot cause a storm.", evidence: ["Wind"],
  },
  {
    title: "The silent hive", letter: "Complete case 11 first. Is the scale reporting? At five minutes without a reading, change Reported to No data. Keep the gain for the last closed hour.",
    operation: "limit", field: "values.rows.0.gap", start: 6,
    hint: "Use the series of closed minutes. Reset the gap after each reading, even when the weight stays the same.", evidence: ["Weight", "Clock"],
  },
  {
    title: "The post route", letter: "How many letters travel between each pair of streets? Use the current addresses in town. Draw Writes from sender street to receiver street.",
    operation: "totals", field: "aggregates.total", start: "count_distinct",
    hint: "Two senders can write to the same recipient.", evidence: ["Resident", "Letter"],
  },
  {
    title: "The ark's answer", letter: "Complete case 7 first. Which species have fewer than two animals? Show these species, their predators and the Eats edges to them.",
    operation: "risk", field: "condition.fn", start: "<=",
    hint: "Two animals are sufficient. Check the census again after an arrival.", evidence: ["Animal", "Eats"],
  },
  {
    title: "The rattling railway", letter: "Which station causes each alarm? Follow Track for zero to 16 steps. Show the worst signal amount and its station tag as blame. Use an empty tag when the amount is zero.",
    operation: "severe", field: "columns.red.args.1.lit", start: 2,
    hint: "Each fixpoint passes a positive value to the next station and subtracts one per track. Include the starting station.", evidence: ["Station", "Track"],
  },
];
