export type Fact = {
  kind: string; tag: string; symbol?: string; rank?: number; groupTag?: string; sex?: string; leftTag?: string; rightTag?: string;
  tick?: number; amount?: number; status?: string; hour?: number; street?: string; removed?: boolean;
};

export const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 1, minute)).toISOString().replace(".000Z", "Z");
const label = (prefix: string, i: number) => prefix + String(i).padStart(4, "0");
const atom = (rank: number, symbol: string): Fact => ({ kind: "Atom", tag: label("a", rank), rank, symbol });
const animal = (rank: number, groupTag: string, sex: string): Fact => ({ kind: "Animal", tag: label("pet", rank), groupTag, rank, sex });
const pair = (kind: string, leftTag: string, rightTag: string): Fact => ({ kind, tag: leftTag + "/" + rightTag, leftTag, rightTag });
const bond = (a: number, b: number) => pair("Bond", label("a", a), label("a", b));
const remove = (f: Fact): Fact => ({ ...f, removed: true });
const weight = (tick: number, amount: number): Fact => ({ kind: "Weight", tag: "scale" + tick, groupTag: "fern", tick, amount, hour: Math.floor(tick / 60) });
const wind = (tick: number, amount: number): Fact => ({ kind: "Wind", tag: "wind" + tick, groupTag: "west", tick, amount });
const loan = (tick: number, status: string): Fact => ({ kind: "Loan", tag: "loan" + tick, groupTag: "atlas", tick, status });
const resident = (tag: string, street: string): Fact => ({ kind: "Resident", tag, street });
const station = (tag: string, amount: number): Fact => ({ kind: "Station", tag, amount });
const track = (a: string, b: string) => pair("Track", a, b);
const food = (a: string, b: string) => pair("Eats", a, b);

export function changes(): Fact[][] {
  const quay = Array.from({ length: 5000 }, (_, rank) =>
    animal(rank, rank >= 4998 ? (rank === 4998 ? "milo" : "faro") : label("species", rank % 298), Math.floor(rank / 298) % 2 ? "M" : "F"));
  const bench = Array.from({ length: 200 }, (_, i) => atom(i, "OHHOOCOOCHHHH"[i] ?? "HOCN"[i % 4]));
  const stages: Fact[][] = [[
    ...bench, bond(0, 1), bond(0, 2), bond(3, 4), bond(5, 6), bond(5, 7), bond(8, 9), bond(8, 10), bond(8, 11), bond(8, 12),
    ...Array.from({ length: 12 }, (_, line) => Array.from({ length: 18 }, (_, i) => {
      const name = (n: number) => "route" + line + "stop" + n;
      return [station(name(i), i === 17 ? 2 : 0), ...(i === 0 ? [] : [track(name(i - 1), name(i))])];
    }).flat()).flat(),
    ...quay, food("species0000", "milo"), food("milo", "faro"), food("species0001", "species0000"),
    ...[0, 1, 2, 3].map(rank => ({ kind: "Report", tag: label("ship", rank), rank, groupTag: "kiri", sex: rank % 2 === 1 ? "M" : "F" })),
    loan(0, "Shelf"), ...Array.from({ length: 60 }, (_, i) => weight(i, 300 + i)),
    wind(57, 21), wind(58, 25), wind(59, 29),
    pair("Letter", "ada", "jo"), pair("Letter", "sam", "jo"),
    resident("ada", "Market"), resident("sam", "Market"), resident("jo", "Bay"),
    station("north", 0), station("park", 0), station("pier", 2), station("east", 1),
    track("north", "park"), track("park", "pier"), track("east", "park"),
  ], [
    atom(200, "S"), atom(201, "O"), atom(4, "O18"), remove(bond(0, 2)), remove(bond(3, 4)),
    remove(quay[0]), pair("SameAs", "ship0000", "ship0002"), loan(4, "Lent"), weight(59, 365),
    resident("sam", "Hill"), remove(track("park", "pier")), station("park", 2),
  ], [
    pair("SameAs", "ship0003", "ship0001"), bond(0, 2), bond(0, 16), bond(3, 201), loan(2, "Lost"),
    animal(5000, "faro", "M"), station("park", 0), station("pier", 0),
  ], [
    remove(bond(0, 16)), bond(0, 5), remove(bond(5, 6)),
    remove(quay[4998]), remove(food("species0000", "milo")), remove(food("milo", "faro")),
    loan(7, "Lost"), station("north", 2),
  ], [
    remove(bond(0, 5)), remove(atom(200, "S")), loan(8, "Shelf"), resident("jo", "Canal"),
    remove(animal(5000, "faro", "M")), station("north", 0),
  ], [weight(65, 365), station("east", 0)], [weight(66, 370), station("pier", 2), track("park", "pier")]];
  const gusts = [49, 61, 65, 62, 39, 34, 37];
  return stages.map((facts, i) => [...facts, wind(60 + i, gusts[i]), { kind: "Clock", tag: "now", tick: 60 + i, hour: 1 }]);
}
