import { change, cut, entity, fields, call, literal, projection, reference, relation, time } from "./exercise.mjs";
import { harbor } from "./passengers.mjs";

function post(hidden) {
  const shipment = hidden ? "C36" : "C24", book = hidden ? "R6" : "H17";
  const inspector = hidden ? "Kim" : "Mira", key = hidden ? "L7" : "L4";
  const address = (tag, street) => change("AddressRow", tag, { tag, street });
  const letter = (tag, sender, receiver, seal = "", freight = "", log = "", alarm = 0, event = "06:00") =>
    change("LetterRow", tag, { tag, sender, receiver, seal, shipment: freight, book: log, event, alarm });
  const notice = (seal, alarm) => letter(key, inspector, "Lee", seal, shipment, book, alarm);
  const cargo = { shipment: "Text", book: "Text", event: "Text", alarm: "Integer" };
  const message = { sender: "Text", receiver: "Text", seal: "Text", ...cargo };
  const town = projection("town", ["AddressRow", "LetterRow"]);
  town.node("residents", town.rows("AddressRow"), "Resident", fields("", "tag", "street"));
  town.node("letters", town.rows("LetterRow"), "Letter", fields("", "tag", ...Object.keys(message)));
  return {
    title: "The post route", sender: "Jo, the postmaster",
    letter: `The courier has a correction from ${inspector} for shipment ${shipment}. Where did each letter go? Which receipt covers the correction to book ${book}?`,
    requirements: [
      "In post, use the current addresses in town. Each sender and receiver is a Resident tag. Make a Street for each current street, with its name as tag. Include streets without mail.",
      "Draw one Writes edge from the sender street to the receiver street for each pair with mail. Put the number of letters in total. Two letters to the same person count twice.",
      "A letter with a seal is signed. Ignore an empty seal for this part. Make a Receipt for each signed letter. Use seal as tag. Put the two street names in origin and destination. Copy shipment, book, event and alarm. A correction replaces the previous receipt.",
    ],
    required: ["join"],
    sources: { AddressRow: { tag: "Text", street: "Text" }, LetterRow: { tag: "Text", ...message } },
    types: { Resident: { street: "Text" }, Letter: message, Street: {}, Receipt: { origin: "Text", destination: "Text", ...cargo } },
    links: { Writes: ["Street", "Street", { total: "Integer" }] },
    ports: { town: ["AddressRow", "LetterRow"], post: ["town"] }, fixed: { town: town.program },
    cuts: [
      cut(0, address(inspector, "Quay"), address("Jo", "Quay"), address("Lee", "Hill"), address("Ali", "Pier"),
        address("Nell", "Gate"), notice("R1", 1), letter("L2", "Jo", "Lee"), letter("L3", "Jo", "Lee"),
        letter("L5", "Jo", "Ali", "R2", "C42", "H71", 1)),
      cut(3, address(hidden ? "Jo" : inspector, "Mill"), letter("L6", "Lee", "Jo")),
      cut(6, letter("L8", inspector, "Lee", "R3", shipment, book, 1, "05:45"), change("LetterRow", hidden ? "L3" : "L2")),
      cut(9, hidden ? address("Ali", "Gate") : address("Nell", "Mill"), letter("L6", "Nell", "Lee")),
      cut(12, letter("L9", "Ali", "Jo"), notice(hidden ? "R9" : "R4", 0), letter("L6", "Nell", "Jo")),
    ],
    proof: { question: `Select the letter that supplied the corrected receipt for ${shipment} at 06:12.`, index: 4, key },
    steps: [
      "A letter gives two resident tags. A resident gives one street. Read the address graph twice. Give the two sets of columns different names.",
      "Use a join for each tag. At 06:03, check the rows for the person who moved. A street saved at the start would send mail to the old address.",
      "Group the rows by both streets. Count the letters before you remove any duplicate addresses. If the total is too small, check the two letters from Jo to Lee.",
      "Use the same rows for the receipts. Keep the signed letters. At 06:12, compare the old and new seals on the same letter. The event time stays at 06:00.",
    ],
    debrief: `The courier delivered the correction to Hill. The dispatcher also needs the number of bees at the dock for shipment ${shipment}.`,
    expected({ rows }) {
      const homes = new Map(rows("AddressRow").map(r => [r.tag, r.street]));
      const post = [...new Set(homes.values())].map(street => entity("Street", street));
      const routes = new Map();
      for (const { sender, receiver, seal, shipment, book, event, alarm } of rows("LetterRow")) {
        const origin = homes.get(sender), destination = homes.get(receiver);
        const pair = origin + "/" + destination;
        if (!routes.has(pair)) routes.set(pair, relation("Writes", "Street/" + origin, "Street/" + destination, { total: 0 }));
        routes.get(pair).properties.total++;
        if (seal) post.push(entity("Receipt", seal, { origin, destination, shipment, book, event, alarm }));
      }
      return { post: [...post, ...routes.values()] };
    },
  };
}

function ark(hidden) {
  const base = harbor(hidden);
  return {
    ...base, title: "The ark's answer", sender: "Sam, the keeper of the register",
    letter: "Which species have fewer than two animals at the dock? Which animals need food from those species, directly or through other animals?",
    requirements: [
      "Read your census from case 7 and foods from case 9. In risk, make one Warning for each Species in the census with total below 2. Keep the species tag and total.",
      "Each Member edge identifies an animal of a species. Each DependsOn edge identifies a food that the species needs. Copy each affected Animal with tag, rank, groupTag and sex. Draw one Needs edge from that animal to each applicable Warning.",
      "Keep each animal once. Remove the warning when a second animal of that species arrives. Omit animals that have no remaining warning.",
    ],
    types: { ...base.types, Warning: { total: "Integer" } }, links: { ...base.links, Needs: ["Animal", "Warning"] },
    ports: { ...base.ports, census: ["harbor"], foods: ["harbor"], risk: ["census", "foods"] }, inherited: { census: 7, foods: 9 },
    steps: [
      "The census gives the count and the members. The food graph gives the full paths as pairs. Find Bee in both graphs. Identify the end of each DependsOn edge.",
      "Keep species with a count below two. Make one warning per species. Match the food end to the warning tag. If the hornet has no warning at 06:00, check the direction of the match.",
      "Match the other end to the species on each Member edge. Write the individual animals and their Needs edges. Two routes to the same food give one warning per animal.",
      "Compare the Bee count before and after the arrival. At two, the warning and its edges disappear. If they remain, check the comparison at the limit.",
    ],
    debrief: "The second bee cleared the warning for Bee. The train still had a storm alarm. Find the record that changed the board.",
    expected(state) {
      const { census, foods } = base.expected(state);
      const risk = [], affected = new Set();
      for (const species of census.filter(e => e.type === "Species" && e.properties.total < 2)) {
        risk.push(entity("Warning", species.tag, { total: species.properties.total }));
        const dependents = new Set(foods.filter(f => f.target === "Species/" + species.tag).map(f => f.source));
        for (const animal of state.rows("AnimalRow")) if (dependents.has("Species/" + animal.groupTag)) {
          if (!affected.has(animal.tag)) risk.push(entity("Animal", animal.tag, animal));
          affected.add(animal.tag);
          risk.push(relation("Needs", "Animal/" + animal.tag, "Warning/" + species.tag));
        }
      }
      return { census, foods, risk };
    },
  };
}

function railway(hidden) {
  const dock = harbor(hidden), mail = post(hidden);
  const shipment = hidden ? "C36" : "C24";
  const service = { station: "Text", groupTag: "Text", shipment: "Text", event: "Text" };
  const train = (tag, station, groupTag, shipment) => change("TrainRow", tag, { tag, station, groupTag, shipment, event: "06:00" });
  const line = (start, end, remove = false) => change("LineRow", start + "/" + end, remove ? undefined : { start, end });
  const branch = ["Lake", ...Array.from({ length: hidden ? 16 : 1 }, (_, i) => "Bay" + i), "Pier"];
  const stops = ["Port", "Mill", "Oak", "Hill", "Gate", ...branch];
  const schedule = [
    cut(0, ...stops.map(tag => change("StopRow", tag, { tag })), train(hidden ? "T9" : "T4", "Port", "Bee", shipment),
      train("T2", "Lake", "Perch", "C42"), line("Port", "Mill"), line("Port", "Oak"), line("Oak", "Port"),
      line("Mill", "Hill"), line("Oak", "Hill"), ...branch.slice(1).map((tag, i) => line(branch[i], tag))),
    cut(4, line("Oak", "Hill", true)),
    cut(7, line("Lake", "Bay0", true)),
    cut(10, line("Lake", "Bay0")),
  ];
  const groups = Object.groupBy([...dock.cuts, ...mail.cuts, ...schedule], c => c.time);
  const cuts = Object.keys(groups).sort().map(time => ({ time, records: groups[time].flatMap(c => c.records) }));
  const rail = projection("rail", ["StopRow", "LineRow", "TrainRow"]);
  rail.node("stops", rail.rows("StopRow"), "Stop", fields("", "tag"));
  rail.edge("lines", rail.rows("LineRow"), "Stop", reference("start"), "Line", "Stop", reference("end"));
  rail.node("trains", rail.rows("TrainRow"), "Train", fields("", "tag", ...Object.keys(service)));
  const signals = projection("signals", ["rail", "post"]);
  const stations = signals.project("stations", signals.match("stops", "rail", "Stop"), { site: reference("a.tag"), level: literal(0) });
  const reports = signals.where("now", signals.match("reports", "post", "Receipt"), call("==", reference("a.event"), literal("06:00")));
  const alerts = signals.project("alerts", reports, { site: reference("a.destination"), level: reference("a.alarm") });
  const levels = signals.summarize("levels", signals.add("all", "union", {}, stations, alerts),
    { tag: reference("site") }, { alarm: call("max", reference("level")) });
  signals.node("lights", levels, "Station", fields("", "tag", "alarm"));
  signals.edge("tracks", signals.pair("lines", "rail", "Stop", "Line", "Stop"), "Station", reference("a.tag"), "Track", "Station", reference("b.tag"));
  signals.node("trains", signals.match("services", "rail", "Train"), "Train", fields("a.", "tag", ...Object.keys(service)));
  return {
    title: "The rattling railway", sender: "Rae, the dispatcher",
    letter: `Two trains had the same departure time. My board said Hold at 06:00. At 06:12 the archive shows Clear for 06:00. Which train was due to take shipment ${shipment}? What changed? Did it leave?`,
    requirements: [
      "The signals graph gives the trains, stations and tracks for 06:00. A signed receipt sets the storm alarm at its destination for that event. Each route has at most one alarm source. Track points from a station to the next station.",
      "In board, make a Signal for each Station. Keep the tag. Use fixpoint for alarm. Set it to 1 if this station or any station ahead has alarm 1. Otherwise set it to 0.",
      "Use traverse for blame. Give the source tag for an alarm at this station or up to 16 tracks ahead. Use Unknown for a more distant alarm and empty text for no alarm.",
      "Make a Board for each Train. Copy tag, station, shipment and event. From post, take the Receipt with the same shipment and event. Copy book and destination. Use the receipt tag for receipt. From census, use the Species total for the train's groupTag as total.",
      "Copy blame from the signal at the train's station. Set aspect to Hold if alarm is 1 or total is below 2. Otherwise use Clear. Set departure to Unknown if there is no departure record. Only use the records available at each revision.",
    ],
    required: ["fixpoint", "traverse"],
    sources: { ...dock.sources, ...mail.sources, StopRow: { tag: "Text" }, LineRow: { start: "Text", end: "Text" }, TrainRow: { tag: "Text", ...service } },
    types: {
      ...dock.types, ...mail.types, Stop: {}, Train: service, Station: { alarm: "Integer" }, Signal: { alarm: "Integer", blame: "Text" },
      Board: { station: "Text", shipment: "Text", event: "Text", book: "Text", destination: "Text", receipt: "Text",
        total: "Integer", blame: "Text", aspect: "Text", departure: "Text" },
    },
    links: { ...dock.links, ...mail.links, Line: ["Stop", "Stop"], Track: ["Station", "Station"] },
    ports: { ...dock.ports, ...mail.ports, census: ["harbor"], rail: ["StopRow", "LineRow", "TrainRow"],
      signals: ["rail", "post"], board: ["signals", "post", "census"] },
    fixed: { ...dock.fixed, ...mail.fixed, rail: rail.program, signals: signals.program }, inherited: { census: 7, post: 14 },
    cuts,
    proof: { question: `Select the correction that changed the 06:00 board for ${shipment}. Did the train leave?`,
      index: cuts.findIndex(c => c.time === time(12)), key: mail.proof.key,
      missing: "A record of the train leaving", choices: ["The signed receipt", "The corrected census", "A record of the train leaving"] },
    steps: [
      "The two trains share one time. Match each receipt by shipment and event. An older event also names the shipment. Keep the two times separate.",
      "Use station tags as keys and the alarm order 0, 1. A station gets the greatest alarm ahead of it. A fixpoint stops when the values agree, even on the loop through Oak.",
      "Follow Track from each station. Include the start. A station with its own alarm must name itself. If an alarm is more than 16 tracks away, the alarm can reach the board without a local source tag.",
      "Match each train to its signal and its species count. The second bee changes the count to two. Hold stays on the board because Hill still reports a storm.",
      "At 06:12, the correction replaces the seal and removes the alarm at Hill for 06:00. Compare the two revisions. The earlier dispatcher had a reason to wait. The later permission gives no evidence of a departure.",
    ],
    debrief: "The correction explains why the two reports differ. The actual departure remains unknown.",
    expected(state) {
      const { census } = dock.expected(state), { post } = mail.expected(state);
      const receipts = post.filter(r => r.type === "Receipt" && r.properties.event === "06:00").map(r => r.properties);
      const lines = state.rows("LineRow"), trains = state.rows("TrainRow"), stops = state.rows("StopRow");
      const alarms = new Set(receipts.filter(r => r.alarm).map(r => r.destination));
      const signals = [
        ...stops.map(s => entity("Station", s.tag, { alarm: Number(alarms.has(s.tag)) })),
        ...lines.map(l => relation("Track", "Station/" + l.start, "Station/" + l.end)),
        ...trains.map(t => entity("Train", t.tag, t)),
      ];
      const affected = new Map([...alarms].map(tag => [tag, { source: tag, distance: 0 }]));
      for (const [station, { source, distance }] of affected) {
        for (const line of lines) if (line.end === station && !affected.has(line.start))
          affected.set(line.start, { source, distance: distance + 1 });
      }
      const board = stops.map(({ tag }) => {
        const alarm = affected.get(tag);
        return entity("Signal", tag, { alarm: Number(!!alarm), blame: !alarm ? "" : alarm.distance > 16 ? "Unknown" : alarm.source });
      });
      for (const { tag, station, groupTag, shipment, event } of trains) {
        const { alarm, blame } = board.find(s => s.tag === station).properties;
        const { tag: receipt, book, destination } = receipts.find(r => r.shipment === shipment && r.event === event);
        const total = state.rows("AnimalRow").filter(a => a.groupTag === groupTag).length;
        board.push(entity("Board", tag, { station, shipment, event, book, destination, receipt, total, blame,
          aspect: alarm || total < 2 ? "Hold" : "Clear", departure: "Unknown" }));
      }
      return { census, post, signals, board };
    },
  };
}

export function dispatch(number, example, hidden) {
  if (number === 14) return post(hidden);
  if (number === 15) return ark(hidden);
  if (number === 16) return railway(hidden);
  throw new Error("Select a case in chapter 4.");
}
