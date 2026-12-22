import type { Fact } from "../../../engine/examples/rattle/world";
import type { Entity, Rel, Snapshot } from "../../src/core/model";

type Properties = Record<string, number | string>;
type Answer = { type: string; tag: string; properties: Properties; source?: string; target?: string; identities?: [string, string][] };

export function answer(number: number, facts: Fact[]): Answer[] {
  const rows = (kind: string) => facts.filter(f => f.kind === kind);
  const result = new Map<string, Answer>();
  const node = (type: string, tag: string, properties: Properties = {}) => {
    const key = type + "/" + tag;
    result.set(key, { type, tag, properties: { tag, ...properties } });
    return key;
  };
  const edge = (type: string, source: string, target: string, properties: Properties = {}) => {
    const tag = source + " to " + target;
    result.set(type + "/" + tag, { type, tag, source, target, properties });
  };
  const paths = (kind: string, start: string, distance: number, directed: boolean) => {
    const known = new Set([start]);
    let frontier = [start];
    const links = rows(kind);
    for (let i = 0; i < distance && frontier.length; i++) {
      const next: string[] = [];
      for (const link of links) {
        if (frontier.includes(link.leftTag!)) next.push(link.rightTag!);
        if (!directed && frontier.includes(link.rightTag!)) next.push(link.leftTag!);
      }
      frontier = next.filter(tag => !known.has(tag));
      frontier.forEach(tag => known.add(tag));
    }
    return [...known].sort();
  };
  if (number <= 5) {
    const atoms = new Map(rows("Atom").map(a => [a.tag, a]));
    const mass: Properties = { H: 1, C: 12, N: 14, O: 16 };
    const atom = (tag: string) => {
      const a = atoms.get(tag)!;
      return node("Atom", tag, { rank: a.rank!, symbol: a.symbol!, ...(number === 2 ? { mass: mass[a.symbol!] ?? 0 } : {}) });
    };
    for (const [tag, a] of atoms) {
      if (number <= 3 && (number === 0 || number === 2 || a.symbol === "O")) atom(tag);
      if (number === 4 && a.symbol === "O") {
        const cluster = paths("Bond", tag, 1, false);
        if (cluster.length === 3 && cluster.filter(t => atoms.get(t)?.symbol === "H").length === 2)
          for (const t of cluster) edge("Contains", node("Water", tag), atom(t));
      }
      if (number === 5) {
        const cluster = paths("Bond", tag, 12, false);
        if (cluster[0] !== tag) continue;
        const formula = ["C", "H", "N", "O", "O18", "S"].map(symbol => {
          const n = cluster.filter(t => atoms.get(t)?.symbol === symbol).length;
          return !n ? "" : n === 1 ? symbol : symbol + n;
        }).join("");
        node("Molecule", tag, { formula });
      }
    }
    if (number === 3) for (const bond of rows("Bond")) {
      if (atoms.get(bond.leftTag!)?.symbol === "O" && atoms.get(bond.rightTag!)?.symbol === "O")
        edge("Bond", atom(bond.leftTag!), atom(bond.rightTag!));
    }
  }
  if ((number >= 6 && number <= 9) || number === 15) {
    const groups = new Map<string, Fact[]>();
    for (const f of rows(number === 8 ? "Report" : "Animal")) {
      if (number === 8 && paths("SameAs", f.tag, 1, false)[0] !== f.tag) continue;
      const key = f.groupTag!;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(f);
    }
    const animal = (a: Fact) => node("Animal", a.tag, { rank: a.rank!, sex: a.sex!, groupTag: a.groupTag! });
    for (const [tag, members] of groups) {
      if (number === 6) {
        for (const sex of ["F", "M"]) {
          const chosen = members.filter(a => a.sex === sex).sort((a, b) => a.tag.localeCompare(b.tag))[0];
          if (chosen) animal(chosen);
        }
      } else if (number === 7 || number === 8) {
        const females = members.filter(a => a.sex === "F").length;
        const species = node("Species", tag, { total: members.length, females, males: members.length - females });
        for (const a of members) edge("Member", species, animal(a));
      } else if (number === 9) {
        const species = node("Species", tag);
        for (const reached of paths("Eats", tag, 8, true))
          if (reached !== tag) edge("DependsOn", species, node("Species", reached));
      } else if (members.length < 2) {
        const rare = node("Species", tag);
        for (const f of rows("Eats")) if (f.rightTag === tag) edge("Eats", node("Species", f.leftTag!), rare);
      }
    }
  }
  const ordered = (type: string) => rows(type).sort((a, b) => a.tick! - b.tick!);
  if (number === 10) for (const f of ordered("Loan")) node("Book", f.groupTag!, { "rattle.status": f.status! });
  if (number === 11 || number === 13) {
    const clock = rows("Clock")[0];
    const values = ordered("Weight");
    const last = values.at(-1)!;
    const closed = values.filter(v => v.tick! < clock.hour! * 60);
    const gain = closed.at(-1)!.amount! - closed[0].amount!;
    if (number === 11) {
      node("Hive", last.groupTag!, { gain });
    } else {
      node("Hive", last.groupTag!, { gain, "rattle.status": clock.tick! - last.tick! >= 5 ? "No data" : "Reported" });
    }
  }
  if (number === 12) {
    let highs = 0, lows = 0, status = "calm";
    for (const row of ordered("Wind")) {
      highs = row.amount! > 60 ? highs + 1 : 0;
      lows = row.amount! < 40 ? lows + 1 : 0;
      if (highs >= 3) status = "storm";
      if (lows >= 3) status = "calm";
      node("Beacon", row.groupTag!, { "rattle.status": status });
    }
  }
  if (number === 14) {
    const homes = new Map(rows("Resident").map(r => [r.tag, node("Street", r.street!)]));
    const totals = new Map<string, number>();
    for (const letter of rows("Letter")) {
      const a = homes.get(letter.leftTag!)!, b = homes.get(letter.rightTag!)!;
      const total = (totals.get(a + "/" + b) ?? 0) + 1;
      totals.set(a + "/" + b, total);
      edge("Writes", a, b, { total });
    }
  }
  if (number === 16) {
    const stations = new Map(rows("Station").map(s => [s.tag, s.amount!]));
    for (const tag of stations.keys()) {
      let amount = 0, blame = "";
      for (const next of paths("Track", tag, 16, true)) {
        const value = stations.get(next)!;
        if (value > amount) { amount = value; blame = next; }
      }
      node("Station", tag, { amount, blame });
    }
  }
  return [...result.values()];
}

const identifiers = new Map<string, Promise<string>>();
function id(kind: "e" | "r", ...parts: string[]): Promise<string> {
  const encoded = JSON.stringify(["lab", ...parts]);
  if (!identifiers.has(encoded)) identifiers.set(encoded, crypto.subtle.digest("SHA-256", new TextEncoder().encode(encoded)).then(hash => {
    let value = kind + ":", n = 0, bits = 0;
    for (const byte of new Uint8Array(hash)) {
      n = (n << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        value += "abcdefghijklmnopqrstuvwxyz234567"[(n >> bits) & 31];
        if (value.length === 28) return value;
      }
    }
    throw new Error("Invalid identity.");
  }));
  return identifiers.get(encoded)!;
}

export async function difference(expected: Answer[], snapshot: Snapshot, explain = false) {
  const actual = new Map<string, Entity | Rel>();
  for (const e of [...snapshot.entities, ...snapshot.relationships]) {
    if (actual.has(e.id)) return "Repeated identifier " + e.id;
    actual.set(e.id, e);
  }
  const ids = new Map(expected.filter(a => !a.source).map(a => {
    const keys = a.identities ?? [[a.type.toLowerCase(), a.tag]];
    const candidates = keys.map(([domain, value]) => id("e", "d:rattle/identity:" + domain, JSON.stringify({ kind: "text", value })));
    return [a.type + "/" + a.tag, candidates.length === 1 ? candidates[0] : Promise.all(candidates).then(values => values.sort()[0])];
  }));
  const wanted = await Promise.all(expected.map(async a => {
    const source = a.source ? await ids.get(a.source) : undefined;
    const target = a.target ? await ids.get(a.target) : undefined;
    const identifier = source && target ? await id("r", "rattle", a.type[0].toLowerCase() + a.type.slice(1), source, target)
      : await ids.get(a.type + "/" + a.tag);
    return { ...a, source, target, identifier };
  }));
  for (const row of wanted) {
    const { type, tag, properties, identifier, source, target } = row;
    const e = identifier && actual.get(identifier);
    const label = type + " " + tag;
    if (!e) {
      if (!explain) return "Missing " + label;
      if (row.source) return "The result has no " + type + " connection from " + tag.replaceAll(/\b\w+\//g, "") + ".";
      if (type === "Bundle" || type === "Molecule") return "The group that starts at " + properties.tag + " has no label. Check which items can reach each other.";
      if (type === "Pet") return "The list does not include " + properties.tag + ". Check the rank of each pet.";
      return "The result does not include the " + type + " with tag “" + properties.tag + "”.";
    }
    if (e.type !== type || ("source" in e ? e.source !== source || e.target !== target : !!source)) return "Incorrect type or connection for " + label;
    for (const [key, v] of Object.entries(properties)) {
      const value = e.props[key];
      if (value?.kind !== (typeof v === "number" ? "integer" : "text") || !("value" in value) || value.value !== String(v)) {
        const seen = value && "value" in value ? String(value.value) : "";
        if (type === "Crate" && key === "contents")
          return "The " + tag + " crate contains " + v + ". " + (seen ? "Its label says “" + seen + "”." : "Its label is empty.");
        if (type === "Atom" && key === "symbol")
          return "The mark on atom " + tag + " is “" + v + "”. The register " + (seen ? "shows “" + seen + "”." : "has no symbol.");
        if (key === "gain") return "The weight of " + tag + " changed by " + v + " grams. " + (seen ? "Your rule gives " + seen + " grams." : "Your rule gives no weight.");
        if (key === "mass") return "The scale must show " + v + " for " + tag + ". " + (seen ? "It shows " + seen + "." : "It shows no mass.");
        if (key === "flag" || key === "aspect") return "The signal at " + tag + " should be “" + v + "”. " + (seen ? "Your signal is “" + seen + "”." : "The signal is missing.");
        if (key === "total") return "The records for " + tag + " give a total of " + v + ". " + (seen ? "Your rule gives " + seen + "." : "The total is missing.");
        if (key === "borrower" && v) return v + " borrowed book " + tag + ". " + (seen ? "Your list names " + seen + "." : "The borrower is missing.");
        return "Check the " + key + " field for " + tag + ". The records give “" + v + "”. " + (seen ? "Your rule gives “" + seen + "”." : "Your rule gives no value.");
      }
    }
    if (Object.keys(e.props).length !== Object.keys(properties).length) return "Extra property on " + label;
    actual.delete(e.id);
  }
  const extra = actual.values().next().value;
  if (extra && explain) {
    const name = (identifier: string) => {
      const tag = snapshot.entities.find(e => e.id === identifier)?.props.tag;
      return tag?.kind === "text" ? tag.value : "an item without a tag";
    };
    if ("source" in extra) return "Your rule connects " + name(extra.source) + " to " + name(extra.target) + ". Check both ends of this " + extra.type + ".";
    if (extra.type === "Proof") return "The reading for " + (extra.props.hive?.kind === "text" ? extra.props.hive.value : "this hive") + " has expired. Your rule still shows it.";
    if (extra.type === "Bead") return "The gate kept bead " + name(extra.id) + ". Compare its full color code with the requested color.";
    if (extra.type === "Passenger") return "The list still counts two animals with tag " + name(extra.id) + ". Check the report from the vet.";
    return "The result has an extra " + extra.type + " with tag “" + name(extra.id) + "”.";
  }
  if (extra) return "Extra " + extra.type + " " + (extra.props.tag?.kind === "text" ? extra.props.tag.value : extra.id);
  return null;
}
