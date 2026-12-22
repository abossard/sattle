import type { Entity, Rel, Snapshot } from "../../src/core/model";

type Properties = Record<string, number | string>;
type Answer = { type: string; tag: string; properties: Properties; source?: string; target?: string; identities?: [string, string][] };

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
