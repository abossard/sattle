export const chain = ["Heron", "Minnow", "Daphnia", "Algae"] as const;
export const meals = chain.slice(1).map((food, i) => ({ hunter: chain[i], food }));
export const backwater = [
  { hunter: "Heron", food: "Perch" }, { hunter: "Perch", food: "Minnow" },
  { hunter: "Minnow", food: "Daphnia" }, { hunter: "Daphnia", food: "Algae" },
  { hunter: "Minnow", food: "Midge" }, { hunter: "Midge", food: "Algae" },
];
