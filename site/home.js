// The example: a home that you know only by telephone. Each record is a note about one cable.
export const things = [
  { tag: "lights" }, { tag: "tv" }, { tag: "lamp" }, { tag: "strip", sensor: "cat" }, { tag: "phone" }, { tag: "pad" }, { tag: "freezer" },
  { tag: "socket1" }, { tag: "socket2" }, { tag: "fuse1" }, { tag: "fuse2" }, { tag: "station", base: true },
].map(t => ({ sensor: "none", ...t }));
export const rows = [
  ["r1", "lights", "tv", "Mia", "The Christmas lights are in the USB port of the TV."],
  ["r2", "tv", "strip", "Mia", "The plug of the TV is in the power strip."],
  ["r3", "lamp", "strip", "Mia", "The plug of the lamp is in the power strip."],
  ["r4", "phone", "strip", "Dad", "The cable of my phone is in the power strip."],
  ["r5", "phone", "pad", "Dad", "My phone lies on the charging pad."],
  ["r6", "pad", "socket2", "Dad", "The charging pad is in socket 2."],
  ["r7", "freezer", "socket2", "Grandma", "The freezer is in socket 2."],
  ["r8", "strip", "socket1", "Mia", "The power strip is in socket 1."],
  ["r9", "socket1", "fuse1", "The label", "Socket 1 is on fuse 1."],
  ["r10", "socket1", "fuse1", "The plan of the electrician", "Socket 1 is on fuse 1."],
  ["r11", "socket2", "fuse2", "The plan of the electrician", "Socket 2 is on fuse 2."],
  ["r12", "fuse1", "station", "The power company", "Fuse 1 gets power from the street."],
  ["r13", "fuse2", "station", "The power company", "Fuse 2 gets power from the street."],
].map(([id, from, to, who, says]) => ({ id, from, to, who, says }));
export const sensors = ["cat"];
// Tonight, the plug of the power strip is in the strip itself. This is the problem that the visitor finds.
export const tonight = [{ w: -1, row: rows.find(r => r.id === "r8") }, { w: 1, row: { id: "r14", from: "strip", to: "strip", who: "Mia", says: "Each plug is in! I looked behind the sofa." } }];
