// The rules of the games. Pure functions and data. No drawing.
import { openWorld, recompute, join, total, joinChange } from "./engine.js";
import { things, rows, sensors } from "./home.js";
const note = id => rows.find(r => r.id === id);

// Game: what goes dark? The engine gives the items that it must calculate again.
export const waves = [
  { text: "The label falls off the fuse box. Note 9 goes.", changes: [{ w: -1, row: note("r9") }], after: "Nothing. The plan of the electrician gives the same information, so the connection stays." },
  { text: "Dad pulls the cable of his phone out of the power strip. Note 4 goes.", changes: [{ w: -1, row: note("r4") }], after: "Only the phone. It still has power, because it also lies on the charging pad." },
  { text: "Mia pulls the plug of the power strip. Note 8 goes.", changes: [{ w: -1, row: note("r8") }], after: "Five things. Four go dark. The phone keeps its power." },
  { text: "Fuse 2 goes off. Note 13 goes.", changes: [{ w: -1, row: note("r13") }], after: "Five things. The fuse, socket 2, the pad and the freezer go dark. The phone now uses the power strip. Eat the ice cream." },
  { text: "The cat lies down on the plug of the power strip.", changes: [{ sensor: "cat", on: false }], after: "The engine calculates five things again, and no result changes. A cat on the plug does not remove a note that you already have." },
];
const loaded = () => { const w = openWorld(things); w.apply(rows.map(row => ({ w: 1, row }))); return w; };
export const waveAnswer = i => loaded().apply(waves[i].changes).touched;

// Game: turn off Dad's phone. An action pulls one plug, switches one fuse or moves the cat.
const inWall = ["r9", "r10", "r11"], swap = (id, ...more) => [...rows.filter(r => r.id !== id), ...more];
export const cuts = [
  { goal: "Make the lamp dark.", tag: "lamp", want: "No", rows, after: "The lamp has one path. Each plug on this path is sufficient." },
  { goal: "It is midnight. Turn off Dad’s phone.", tag: "phone", want: "No", rows, after: "The phone has two paths. You must break both." },
  { goal: "Dad moves the charging pad into the same power strip. Turn off his phone again.", tag: "phone", want: "No", rows: swap("r6", { id: "r14", from: "pad", to: "strip" }), after: "Two chargers in one power strip look safe. They are not. One action is sufficient." },
  { goal: "Mia plugs the free end of the power strip into the strip itself. Make the lamp dark.", tag: "lamp", want: "No", rows: [...rows, { id: "r15", from: "strip", to: "strip" }], after: "The new cable makes a circle. A circle gives no power, so the lamp is as easy as before." },
  { goal: "Make the lamp Unknown.", tag: "lamp", want: "Unknown", rows, after: "Pull the plug and put the cat on it. Now nobody can see if the plug is in a different socket." },
];
export const cutResult = (level, off) => recompute(things, level.rows.filter(r => !off.has(r.id)), sensors.filter(s => off.has(s))).value;
export function fewest(level, max = 4) {
  const actions = [...level.rows.map(r => r.id).filter(id => !inWall.includes(id)), ...sensors];
  const pick = (n, from) => n ? actions.slice(from).flatMap((a, i) => pick(n - 1, from + i + 1).map(rest => [a, ...rest])) : [[]];
  for (let n = 1; n <= max; n++) { const found = pick(n, 0).filter(p => cutResult(level, new Set(p))[level.tag] === level.want); if (found.length) return { n, found }; }
}
export const fixed = inWall;

// Game: all plugs in, all lights out. Three plugs, and each one goes into strip A, strip B or the wall.
export const plugs = ["lamp", "A", "B"], holes = ["A", "B", "wall"];
export function lit(where) {
  const list = [...plugs.map(tag => ({ tag, sensor: "none" })), { tag: "wall", sensor: "none", base: true }];
  return recompute(list, plugs.filter(p => where[p]).map(p => ({ id: p, from: p, to: where[p] }))).value;
}
export const ways = holes.flatMap(l => holes.flatMap(a => holes.map(b => ({ lamp: l, A: a, B: b }))));
export const allDark = w => plugs.every(p => w[p] && lit(w)[p] !== "Yes");

// Game: is it off now? Which fuse supplies which room? houses[i][f] is the room of fuse f.
export const labels = ["Baby room", "Disco", "Do not touch", "???"], rooms = ["Kitchen", "Living room", "Cellar", "Office"];
export const houses = [[2, 0, 3, 1], [1, 3, 0, 2], [3, 2, 1, 0]];
export const shout = (house, off) => off.map(f => houses[house][f]).sort();
// The assignments that agree with all answers of Mia.
const orders = (list, head = []) => list.length ? list.flatMap(x => orders(list.filter(y => y !== x), [...head, x])) : [head];
export const possible = (house, tests) => orders([0, 1, 2, 3]).filter(p => tests.every(off => String(off.map(f => p[f]).sort()) === String(shout(house, off))));

// Game: who melted the ice cream? Times are half hours after 12:00. [about, learned, power, who, says]
export const signals = [[2, 2, true, "Mia", "The freezer is on."], [6, 14, false, "Grandma", "At three I pulled a plug for the vacuum cleaner."], [10, 16, true, "Grandma", "At five I put it back."]]
  .map(([about, learned, power, who, says], i) => ({ id: i + 1, about, learned, power, who, says }));
export const board = (about, learned) => signals.filter(r => r.about <= about && r.learned <= learned).sort((x, y) => x.about - y.about || x.learned - y.learned).at(-1);
export const boardTasks = [
  { text: "At 16:00 you look at your notes and buy ice cream. Show what the notes said at 16:00 about 16:00.", hint: "Set both clocks to 16:00.", ok: (a, l) => a === 8 && l === 8, after: "The notes said that the freezer was on. With the notes of that time, this was correct." },
  { text: "Keep the first clock at 16:00. Find the first time at which the notes say that the freezer was off at 16:00.", hint: "Move only the second clock.", ok: (a, l) => a === 8 && l === 14, after: "At 19:00 Grandma talks at dinner. The freezer did not change at 19:00. Only your notes changed." },
  { text: "Set the second clock to 20:00. Find the last half hour without power.", hint: "Set the second clock to 20:00. Then move the first clock.", ok: (a, l) => l === 16 && a === 9, after: "The freezer was off from 15:00 to 17:00. Two hours. The ice cream is now a drink, and the notes prove that it was not you." },
];

// Game: two worlds. Each reading is the value that the instrument shows in world A and in world B.
export const worlds = [
  { title: "The light in the fridge", record: "The door is closed. It is white.", ask: "Is the light off when the door is closed?", a: "The light is always on.", b: "The light goes off with the door.",
    tools: [["Open the door and look", "light", "light"], ["Open the door very quickly", "light", "light"], ["Leave a phone inside that makes a video", "light", "dark"]], lesson: "Everybody opens the door. This test can never decide, because the door changes the light. The instrument must be inside." },
  { title: "The dark lamp", record: "Mia: The lamp in the hall is dark.", ask: "Does the socket have power?", a: "The socket has no power.", b: "The bulb is broken.",
    tools: [["Look at the lamp again", "dark", "dark"], ["Press the switch ten times", "dark", "dark"], ["Put a phone charger into the same socket", "nothing", "it charges"]], lesson: "A dark lamp is not proof of a dead socket. Use a different device in the same place." },
  { title: "The cat is on it", record: "Mia: The plug of the power strip is in. The cat lies on it.", ask: "Does the power strip have power?", a: "The plug is in the wall.", b: "The plug is in the power strip itself.",
    tools: [["Ask Mia again", "it is plugged in", "it is plugged in"], ["Count the loose plugs", "0", "0"], ["Lift the cat", "a plug in the wall", "a plug in the strip"]], lesson: "Mia is correct in both worlds. Nobody lied. The question was wrong: ask where the plug is, not if it is in." },
  { title: "The accepted order", real: "This case is real. We recorded one order at two times on 14 December 2026: while the reader was paused, and after it resumed.", record: "The shop answered 201, created. The queue shows 0 waiting messages.", ask: "Is the order in the database?", a: "The reader of the queue is paused. The database holds 0 orders.", b: "The reader works. The database holds 1 order.",
    tools: [["The answer of the shop again", "201", "201"], ["The number of waiting messages again", "0", "0"], ["The number of messages without a receipt", "1", "0"]], lesson: "The first count does not include a message that the reader took and did not complete. One more number separates the worlds." },
  { title: "Two blue marks", record: "Your message to Grandma has two blue marks. It is read.", ask: "Did Grandma read it?", a: "Grandma read it.", b: "The cat walked across the phone and opened it.",
    tools: [["The time of the marks", "14:02", "14:02"], ["The last time online", "14:02", "14:02"], ["Send it again and look at the marks", "blue", "blue"]], lesson: "The phone knows that somebody opened the message. It does not know who. The honest answer is Unknown. Call her." },
];
export const splits = ([, a, b]) => a !== b;

// Game: the list of Uncle Bob. Devices (k = strip) and strips (k = strip). Bob forgets pairs that are new on both lists.
export const bobCards = [
  { id: "tv", side: "a", k: "White strip", v: "TV", text: "The TV goes into the white strip" }, { id: "lamp", side: "a", k: "White strip", v: "Lamp", text: "The lamp goes into the white strip" }, { id: "lights", side: "a", k: "Red strip", v: "Christmas lights", text: "The lights go into the red strip" },
  { id: "white", side: "b", k: "White strip", v: "socket 1", text: "The white strip goes into socket 1" }, { id: "red", side: "b", k: "Red strip", v: "socket 2", text: "The red strip goes into socket 2" },
];
export function bobDay({ have = [], books = [] }, picked) {
  const row = id => bobCards.find(c => c.id === id), list = (ids, side) => ids.map(row).filter(c => c.side === side).map(({ k, v }) => ({ w: 1, k, v }));
  const delta = side => picked.map(id => [row(id), have.includes(id) ? -1 : 1]).filter(([c]) => c.side === side).map(([{ k, v }, w]) => ({ w, k, v }));
  const next = [...have.filter(id => !picked.includes(id)), ...picked.filter(id => !have.includes(id))];
  const mine = [...books, ...joinChange(list(have, "a"), list(have, "b"), delta("a"), delta("b"), false)];
  return { have: next, books: mine, bob: total(mine), truth: total(join(list(next, "a"), list(next, "b"))) };
}
