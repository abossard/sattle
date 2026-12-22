// One small world with two sets of names. The graph, the records and the rule are the same.
export const things = [
  { tag: "heron", sensor: "bank" }, { tag: "kite", sensor: "bank" }, { tag: "frog", sensor: "bank" },
  { tag: "perch", sensor: "deck" }, { tag: "minnow", sensor: "deck" },
  { tag: "daphnia", sensor: "lens" }, { tag: "midge", sensor: "lens" }, { tag: "algae", sensor: "lens", base: true },
];
export const rows = [
  ["r1", "heron", "perch"], ["r2", "heron", "minnow"], ["r3", "heron", "minnow"], ["r4", "kite", "frog"],
  ["r5", "perch", "minnow"], ["r6", "frog", "midge"], ["r7", "minnow", "daphnia"], ["r8", "minnow", "midge"],
  ["r9", "daphnia", "algae"], ["r10", "midge", "algae"],
].map(([id, from, to]) => ({ id, from, to }));
export const place = { heron: [250, 60], kite: [560, 60], perch: [130, 180], frog: [590, 200], minnow: [290, 255], daphnia: [190, 375], midge: [430, 360], algae: [320, 480] };
