// The rules of the games. Pure functions and data. No drawing.
import { openWorld, recompute, join, total, joinChange } from "./engine.js";
import { things, rows } from "./pond.js";

// Game: which items does the engine calculate again? The engine gives the correct set.
export const waves = [
  { text: "Record 5 is withdrawn: the perch eats the minnow.", changes: [{ w: -1, row: rows[4] }], after: "The change starts at the perch. The heron eats the perch, so the engine calculates the heron again. The heron stays Fed, because it also eats minnows." },
  { text: "Record 2 is withdrawn: the heron eats the minnow.", changes: [{ w: -1, row: rows[1] }], after: "The engine calculates no item again. Record 3 gives the same information, so the link stays." },
  { text: "Record 10 is withdrawn: the midge eats algae.", changes: [{ w: -1, row: rows[9] }], after: "The engine calculates six items again. Only three get a new answer: the midge, the frog and the kite. The others have a second path." },
  { text: "The bank camera goes off. It looks at the heron, the kite and the frog.", changes: [{ sensor: "bank", on: false }], after: "The engine calculates three items again, and no answer changes. A camera that is off does not remove a record that is already there." },
  { text: "A new record arrives: the perch also eats the frog.", changes: [{ w: 1, row: { id: "r11", from: "perch", to: "frog" } }], after: "Only the perch and the heron are above the new link. The frog keeps its answer. Its own food did not change." },
];
export const waveAnswer = i => { const w = openWorld(things); w.apply(rows.map(row => ({ w: 1, row }))); return w.apply(waves[i].changes).touched; };

// Game: starve the heron. An action withdraws one record or sets one camera to off.
export const cuts = [
  { goal: "Make the kite Hungry.", tag: "kite", want: "No", rows, after: "The kite has one path. Without one record on this path, the kite is Hungry." },
  { goal: "Make the heron Hungry.", tag: "heron", want: "No", rows, after: "The heron has many paths. An answer stands while one path stands." },
  { goal: "Now the minnow also eats the perch. Does this circle make the heron safer? Make it Hungry.", tag: "heron", want: "No", rows: [...rows, { id: "r11", from: "minnow", to: "perch" }], after: "Perch eats minnow, and minnow eats perch. Food that goes in a circle feeds nobody. The rule finds this, because each path must end at the algae." },
  { goal: "Make the heron Unknown.", tag: "heron", want: "Unknown", rows, after: "Break the paths, and also set one camera to off. Then a missing record can be a meal that the camera did not see." },
  { goal: "Two new records help the heron. Make it Hungry again.", tag: "heron", want: "No", rows: [...rows, { id: "r11", from: "heron", to: "frog" }, { id: "r12", from: "perch", to: "algae" }], after: "More support makes an answer stronger. You need one more action." },
];
export const cutResult = (level, off) => recompute(things, level.rows.filter(r => !off.has(r.id)), ["bank", "deck", "lens"].filter(s => off.has(s))).value;
export function fewest(level, max = 4) {
  const actions = [...level.rows.map(r => r.id), "bank", "deck", "lens"];
  const pick = (n, from) => n ? actions.slice(from).flatMap((a, i) => pick(n - 1, from + i + 1).map(rest => [a, ...rest])) : [[]];
  for (let n = 1; n <= max; n++) { const found = pick(n, 0).filter(p => cutResult(level, new Set(p))[level.tag] === level.want); if (found.length) return { n, found }; }
}

// Game: two worlds. Each reading is the value that the instrument shows in world A and in world B.
export const worlds = [
  { title: "The sent packet", record: "The network saw a packet go from the portal to the orders service.", ask: "Did the portal get its data?", a: "The service answered: here is your data.", b: "The service answered: I am out of order.",
    tools: [["A second network record of the same packet", "packet seen", "packet seen"], ["A ready light on the service", "ready", "ready"], ["The answer that the portal received", "200, data", "503, error"]], lesson: "A sent packet does not prove an answer. Read the instrument at the end that your question is about." },
  { title: "The quiet camera", record: "No picture arrived from the camera since 06:00.", ask: "Did an animal pass?", a: "No animal passed.", b: "A heron passed. The picture was lost on its way.",
    tools: [["A signal that the camera is alive", "alive", "alive"], ["One more hour without a picture", "no picture", "no picture"], ["A counter inside the camera, before the picture is sent", "0 pictures taken", "1 picture taken"]], lesson: "No record is not the same as zero events. You need a count from a point before the loss." },
  { title: "The key", record: "The key list says that Ada has a key to the archive.", ask: "Was Ada in the archive today?", a: "Ada stayed at home.", b: "Ada was there at 05:52.",
    tools: [["A newer copy of the key list", "Ada has a key", "Ada has a key"], ["The door log with names", "no entry", "Ada, 05:52"], ["The name on the door", "Archive", "Archive"]], lesson: "A permission is not proof of use. A key list does not show who opened the door." },
  { title: "Two packers", record: "Two parcels, M and N. Two packers, Cleo and Dan. Each packer finished one parcel.", ask: "Who packed parcel M?", a: "Cleo packed M. Dan packed N.", b: "Dan packed M. Cleo packed N.",
    tools: [["The number of finished parcels", "2", "2"], ["The work hours of both packers", "both 8 hours", "both 8 hours"], ["The name on the receipt of parcel M", "Cleo", "Dan"]], lesson: "Totals do not show who did what. The record must name both the parcel and the packer." },
  { title: "The accepted order", real: "This case is real. We recorded one order at two times on 14 December 2026: while the reader was paused, and after it resumed.", record: "The shop answered 201, created. The queue shows 0 waiting messages.", ask: "Is the order in the database?", a: "The reader of the queue is paused. The database holds 0 orders.", b: "The reader works. The database holds 1 order.",
    tools: [["The answer of the shop again", "201", "201"], ["The number of waiting messages again", "0", "0"], ["The number of messages without a receipt", "1", "0"]], lesson: "The first count does not include a message that the reader took and did not complete. One more number separates the worlds." },
  { title: "The slow screen", record: "The server finished its answer in 10 milliseconds.", ask: "Did the user see the answer in less than one second?", a: "The screen showed it at once.", b: "The screen froze for five seconds, then showed it.",
    tools: [["The complete server log", "10 ms", "10 ms"], ["Every packet on the network", "same packets", "same packets"], ["Every query in the database", "same queries", "same queries"]], lesson: "No instrument in the data centre can see the screen. The honest answer is Unknown." },
];
export const splits = ([, a, b]) => a !== b;

// Game: the 06:00 board. [about, learned, signal] in minutes after 05:50.
export const signals = [[2, 3, "Clear"], [8, 9, "Hold"], [8, 22, "Clear"], [5, 28, "Hold"]].map(([about, learned, signal], i) => ({ id: i + 1, about, learned, signal }));
export const board = (about, learned) => signals.filter(r => r.about <= about && r.learned <= learned).sort((x, y) => x.about - y.about || x.learned - y.learned).at(-1);
export const boardTasks = [
  { hint: "Set both clocks to 06:00.", text: "Show the board that the dispatcher saw at 06:00.", ok: (a, l) => a === 10 && l === 10, after: "The board said Hold. That was correct with the records of that minute." },
  { hint: "Keep the event time at 06:00 and move the second clock.", text: "Keep the event time at 06:00. Find the first minute at which the archive shows Clear for 06:00.", ok: (a, l) => a === 10 && l === 22, after: "At 06:12 a correction arrived for 05:58. The event did not change. Only the evidence changed." },
  { hint: "Set the second clock to 06:20 and move the first clock.", text: "Set the second clock to 06:20. Find an event time for which the archive shows Hold.", ok: (a, l) => l === 30 && board(a, l)?.signal === "Hold", after: "Record 4 arrived last, but its event time is 05:55. It changes only the answers for 05:55 to 05:57. The newest record is not always about the newest event." },
];

// Game: one hare or two? The passengers of the archive case. Counts of hares and of printed tags after each event.
export const hares = [
  { time: "06:00", text: "The list of the north boat: hare J, hare K and a copy of the line for K. The list of the south boat: hare J.", add: ["N:J", "N:K", "S:J"] },
  { time: "06:01", text: "The vet confirms: tag J is the same hare on both lists.", vet: ["J", true] },
  { time: "06:02", text: "The south boat adds hare K. The vet has no information about K.", add: ["S:K"] },
  { time: "06:03", text: "The vet withdraws the statement about J.", vet: ["J", false] },
];
export function hareCount(upTo) {
  const seen = new Set(), same = new Set();
  for (const e of hares.slice(0, upTo + 1)) { e.add?.forEach(x => seen.add(x)); if (e.vet) e.vet[1] ? same.add(e.vet[0]) : same.delete(e.vet[0]); }
  return { animals: new Set([...seen].map(x => same.has(x.slice(2)) ? x.slice(2) : x)).size, tags: new Set([...seen].map(x => x.slice(2))).size };
}

// Game: the lazy clerk. Passengers (k = boat) and ports (k = boat). The clerk forgets rows that are new on both lists.
export const clerkCards = [
  { id: "hare1", side: "a", k: "Boat 1", v: "Hare", text: "Hare takes Boat 1" }, { id: "goat2", side: "a", k: "Boat 2", v: "Goat", text: "Goat takes Boat 2" }, { id: "owl1", side: "a", k: "Boat 1", v: "Owl", text: "Owl takes Boat 1" },
  { id: "reed1", side: "b", k: "Boat 1", v: "Reed", text: "Boat 1 goes to Reed" }, { id: "bell2", side: "b", k: "Boat 2", v: "Bell", text: "Boat 2 goes to Bell" },
];
export function clerkDay({ have = [], books = [] }, picked) {
  const row = id => clerkCards.find(c => c.id === id), rows = (ids, side) => ids.map(row).filter(c => c.side === side).map(({ k, v }) => ({ w: 1, k, v }));
  const delta = side => picked.map(id => [row(id), have.includes(id) ? -1 : 1]).filter(([c]) => c.side === side).map(([{ k, v }, w]) => ({ w, k, v }));
  const next = [...have.filter(id => !picked.includes(id)), ...picked.filter(id => !have.includes(id))];
  const change = joinChange(rows(have, "a"), rows(have, "b"), delta("a"), delta("b"), false);
  const mine = [...books, ...change];
  return { have: next, books: mine, clerk: total(mine), truth: total(join(rows(next, "a"), rows(next, "b"))) };
}

// Game: shuffle the mail. Three slips about one book. The tick is the event time in minutes after 05:00.
export const slips = [{ id: "s1", tick: 1, who: "Jo", text: "05:01, Jo borrows the book" }, { id: "s2", tick: 7, who: "Mira", text: "05:07, Mira borrows the book" }, { id: "s3", tick: 4, who: "", text: "05:04, the book comes back" }];
// key "slip" keeps each slip. key "book" keeps only the last slip that arrived.
export function holder(order, key) {
  const kept = key === "slip" ? order.map(id => slips.find(s => s.id === id)) : order.slice(-1).map(id => slips.find(s => s.id === id));
  return kept.reduce((last, s) => (!last || s.tick > last.tick ? s : last), undefined);
}
export const orders = slips.flatMap(a => slips.filter(b => b !== a).map(b => [a.id, b.id, slips.find(c => c !== a && c !== b).id]));

// Game: break the rule. Four rules that select oxygen. Only the first one is correct.
export const oxygen = [["is exactly O", s => s === "O"], ["starts with O", s => s.startsWith("O")], ["ends with O", s => s.endsWith("O")], ["contains O", s => s.includes("O")]];
export const exposed = symbols => oxygen.map(([, rule]) => symbols.some(s => rule(s) !== oxygen[0][1](s)));
