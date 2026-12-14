import { gkqlLanguage, initialFields, type FieldSpec } from "./gkql-language";

export interface GkqlVerb {
  id: string;
  verb: string;
  graph?: string;
  source?: string;
  pattern?: GkqlDrawing;
  target?: GkqlDrawing;
  [key: string]: unknown;
}

export interface GkqlDrawing {
  nodes?: { var: string; label: string; [key: string]: unknown }[];
  edges?: { var: string; label: string; from: string; to: string; [key: string]: unknown }[];
}

export interface GkqlWire { from: string; to: string; port?: string }

export interface GkqlProgram {
  graph: string;
  ontology: string;
  inputs: { name: string; ontology?: string; rows?: string; [key: string]: unknown }[];
  parameters: { name: string; kind: string; default?: unknown }[];
  verbs: GkqlVerb[];
  wires: GkqlWire[];
  [key: string]: unknown;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown, ...keys: string[]) => record(value) && keys.every((key) => typeof value[key] === "string");
const items = (value: unknown, valid: (item: unknown) => boolean) => Array.isArray(value) && value.every(valid);
const drawing = (value: unknown) => value == null || record(value)
  && (value.nodes == null || items(value.nodes, (node) => strings(node, "var", "label")))
  && (value.edges == null || items(value.edges, (edge) => strings(edge, "var", "label", "from", "to")));

const rawJson = (JSON as typeof JSON & { rawJSON?: (text: string) => object }).rawJSON;

function validDrawing(field: FieldSpec, value: unknown): boolean {
  if (value == null) return true;
  switch (field.kind) {
    case "drawing": return drawing(value);
    case "list": return !Array.isArray(value) || value.every((v) => validDrawing(field.item, v));
    case "map": return !record(value) || Object.values(value).every((v) => validDrawing(field.item, v));
    case "record": return !record(value) || Object.entries(field.fields).every(([key, child]) => validDrawing(child, value[key]));
    default: return true;
  }
}

const jsonText = (text: string) => text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
  (token) => token.startsWith("/") ? token.replace(/[^\r\n]/g, " ") : token);
export const hasComments = (text: string) => jsonText(text) !== text;

/** GKQL distinguishes integers from decimals and can represent integers larger than Number.MAX_SAFE_INTEGER. */
export const readGkqlJson = (text: string): unknown => JSON.parse(jsonText(text), (_, value, context?: { source?: string }) => {
  const spelling = context?.source;
  return typeof value === "number" && spelling && rawJson && spelling !== JSON.stringify(value) ? rawJson(spelling) : value;
});

export function canEditGkqlStructure(text: string): boolean {
  if (hasComments(text)) return false;
  if (rawJson) return true;
  const tokens = text.matchAll(/"(?:[^"\\]|\\.)*"|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/gs);
  return [...tokens].every(([, number]) => number === undefined || number === JSON.stringify(Number(number)));
}

/** Check the parts used by the editor. The engine validates the executable semantics on store. */
export function readGkql(text: string, language = gkqlLanguage): GkqlProgram {
  const value = readGkqlJson(text);
  if (!record(value) || !strings(value, "graph", "ontology")
    || !items(value.inputs, (input) => strings(input, "name"))
    || !items(value.parameters, (parameter) => strings(parameter, "name", "kind"))
    || !items(value.verbs, (verb) => record(verb) && strings(verb, "id", "verb") && Object.entries(language.nodes.get(String(verb.verb))?.fields ?? {})
      .every(([key, field]) => validDrawing(field, verb[key])))
    || !items(value.wires, (wire) => record(wire) && strings(wire, "from", "to") && (wire.port == null || typeof wire.port === "string"))) {
    throw new Error("Expected a GKQL program with inputs, parameters, operations and wires.");
  }
  return value as GkqlProgram;
}

export const printGkql = (program: GkqlProgram) => JSON.stringify(program, null, 2) + "\n";
export const wirePort = (wire: GkqlWire) => wire.port ?? "in";

export const authorableVerbs = [...gkqlLanguage.nodes.keys()];

export const verbStyle = (verb: string, language = gkqlLanguage) => language.nodes.get(verb)?.group ?? "transform";
export const portsFor = (verb: string, language = gkqlLanguage) => language.nodes.get(verb)?.ports.map((p) => p.name) ?? [];

export function appendVerb(program: GkqlProgram, verb: string, language = gkqlLanguage): GkqlProgram {
  const plugin = language.nodes.get(verb);
  if (!plugin) return program;
  const prefix = verb.replaceAll("-", "_");
  const used = new Set(program.verbs.map((node) => node.id));
  let id = prefix;
  for (let index = 2; used.has(id); ++index) id = `${prefix}${index}`;
  const fields = initialFields(plugin.fields, language);
  for (const [key, spec] of Object.entries(plugin.fields)) {
    if (spec.kind === "input" && !spec.optional) fields[key] = program.inputs.find((input) => input[spec.accepts])?.name ?? "";
  }
  return { ...program, verbs: [...program.verbs, { ...fields, verb, id }] };
}

export function renameVerb(program: GkqlProgram, old: string, id: string): GkqlProgram {
  if (id === old || !id.trim() || program.verbs.some((v) => v.id === id)) return program;
  return { ...program,
    verbs: program.verbs.map((v) => v.id === old ? { ...v, id } : v),
    wires: program.wires.map((w) => ({ ...w, from: w.from === old ? id : w.from, to: w.to === old ? id : w.to })),
  };
}

export function removeVerb(program: GkqlProgram, id: string): GkqlProgram {
  return { ...program, verbs: program.verbs.filter((verb) => verb.id !== id), wires: program.wires.filter((wire) => wire.from !== id && wire.to !== id) };
}

export function rewire(program: GkqlProgram, to: string, port: string, from: string, previous?: GkqlWire, language = gkqlLanguage): GkqlProgram {
  if (!from) return { ...program, wires: program.wires.filter((wire) => wire !== previous) };
  const target = program.verbs.find((node) => node.id === to);
  const many = target && language.nodes.get(target.verb)?.ports.find((p) => p.name === port)?.many;
  if (!many && program.wires.some((wire) => wire.from === from && wire.to === to && wirePort(wire) === port)) return program;
  const wire = port === "in" ? { from, to } : { from, to, port };
  return { ...program, wires: previous ? program.wires.map((item) => item === previous ? wire : item) : [...program.wires, wire] };
}

/** A fold's policy: the step on its policy input and the policy columns it names, each with the literal that step gives it (none when computed). */
export function foldPolicy(program: GkqlProgram, fold: GkqlVerb, policy = gkqlLanguage.nodes.get(fold.verb)?.policy): { source?: GkqlVerb; columns: { name: string; lit?: { value: unknown } }[] } {
  if (!policy) return { columns: [] };
  const wire = program.wires.find((item) => item.to === fold.id && wirePort(item) === policy.port);
  const source = program.verbs.find((verb) => verb.id === wire?.from);
  const names = (fold[policy.field] as Record<string, unknown> | undefined)?.[policy.names];
  const given = (source?.[policy.values] ?? {}) as Record<string, { lit?: unknown } | undefined>;
  const columns = (Array.isArray(names) ? names.filter((name): name is string => typeof name === "string") : [])
    .map((name) => record(given[name]) && "lit" in given[name] ? { name, lit: { value: given[name].lit } } : { name });
  return { source, columns };
}

/** Valid source candidates exclude the destination, sinks and downstream operations. */
export function sourcesFor(program: GkqlProgram, to: string, language = gkqlLanguage): GkqlVerb[] {
  const downstream = new Set([to]);
  const queue = [to];
  for (const id of queue) {
    for (const wire of program.wires) if (wire.from === id && !downstream.has(wire.to)) {
      downstream.add(wire.to);
      queue.push(wire.to);
    }
  }
  return program.verbs.filter((node) => !downstream.has(node.id) && verbStyle(node.verb, language) !== "output");
}

/**
 * An element of a program as the engine's diagnostics name it below the projection id: `verb:ID`, `wire:FROM>TO.PORT` or `port:NAME`.
 * The editor selects and marks elements by this name, so its own findings and the engine's land on the same element.
 */
export const verbFocus = (id: string) => `verb:${id}`;
export const wireFocus = (wire: GkqlWire, program?: GkqlProgram) => {
  const index = program?.wires.filter((w) => w.from === wire.from && w.to === wire.to && wirePort(w) === wirePort(wire)).indexOf(wire) ?? 0;
  return `wire:${wire.from}>${wire.to}.${wirePort(wire)}${index > 0 ? "#" + (index + 1) : ""}`;
};

/** The element a diagnostic of projection `projectionId` names, or null: an operator `op:ID_n` the engine lowered from verb ID (or a port of it) names that verb. */
export function focusOf(program: GkqlProgram, projectionId: string, focus: string): string | null {
  if (!focus.startsWith(projectionId + "/")) return null;
  const local = focus.slice(projectionId.length + 1);
  const op = /^op:(.+)_\d+$/.exec(local.split("/")[0]);
  const verb = op ? op[1] : local.startsWith("verb:") ? local.slice(5) : null;
  if (verb !== null) return program.verbs.some((v) => v.id === verb) ? verbFocus(verb) : null;
  if (local.startsWith("port:") || program.wires.some((wire) => wireFocus(wire, program) === local)) return local;
  return null;
}

/**
 * The rows after each verb, from a draft preview's operators (in plan order): a verb's last operator is its output. A sink writes to its
 * graph and holds no rows, so it has no count.
 */
export function rowsByVerb(program: GkqlProgram, projectionId: string, operators: readonly { op: string; rows: string }[], language = gkqlLanguage): Map<string, string> {
  const sinks = new Set(program.verbs.filter((v) => verbStyle(v.verb, language) === "output").map((v) => verbFocus(v.id)));
  const rows = new Map<string, string>();
  for (const o of operators) {
    const focus = focusOf(program, projectionId, o.op);
    if (focus?.startsWith("verb:") && !sinks.has(focus)) rows.set(focus, o.rows);
  }
  return rows;
}

export interface GkqlProblem { focus: string; message: string }

/** What the editor can tell before the engine checks: names, wires, unconnected ports, cycles and missing sources. Pure; in program order. */
export function checkGkql(program: GkqlProgram, language = gkqlLanguage): GkqlProblem[] {
  const problems: GkqlProblem[] = [];
  const byId = new Map<string, GkqlVerb>();
  const duplicate = new Set<string>();
  for (const verb of program.verbs) {
    if (byId.has(verb.id)) { duplicate.add(verb.id); problems.push({ focus: verbFocus(verb.id), message: `two operations are named ${verb.id}` }); }
    byId.set(verb.id, verb);
  }
  for (const wire of program.wires) {
    const to = byId.get(wire.to);
    if (!byId.has(wire.from) || !to) problems.push({ focus: wireFocus(wire, program), message: `the wire ${wire.from} → ${wire.to} joins an operation the program does not have` });
    else if (verbStyle(byId.get(wire.from)!.verb, language) === "output") problems.push({ focus: wireFocus(wire, program), message: `${wire.from} does not produce rows.` });
    else if (language.nodes.has(to.verb) && !portsFor(to.verb, language).includes(wirePort(wire))) problems.push({ focus: wireFocus(wire, program), message: `${wire.to} has no input ${wirePort(wire)}` });
  }
  for (const verb of program.verbs) {
    if (duplicate.has(verb.id)) continue;
    const focus = verbFocus(verb.id);
    if (program.wires.some((wire) => wire.to === verb.id && reaches(program, verb.id, wire.from))) {
      problems.push({ focus, message: `${verb.id} reads its own output` });
      continue;
    }
    const plugin = language.nodes.get(verb.verb);
    if (!plugin) continue;
    for (const { name, min = 1, many } of plugin.ports) {
      const count = program.wires.filter((w) => w.to === verb.id && byId.has(w.from) && wirePort(w) === name).length;
      if (count < min) problems.push({ focus, message: min > 1 ? `${verb.id} needs at least ${min} connections on ${name}.`
        : `${name === "in" ? "the input" : `the ${name} input`} of ${verb.id} is not connected` });
      if (count > 1 && !many) problems.push({ focus, message: `${verb.id} accepts only one connection on ${name}.` });
    }
    for (const [key, field] of Object.entries(plugin.fields)) {
      if (field.kind === "input" && !(field.optional && verb[key] == null) && !program.inputs.some((p) => p[field.accepts] && p.name === verb[key]))
        problems.push({ focus, message: `${verb.id} needs ${field.accepts === "rows" ? "source rows" : "a source graph"}` });
    }
  }
  return problems;
}

/** Whether `to` is downstream of `from` (or is it). */
function reaches(program: GkqlProgram, from: string, to: string): boolean {
  const seen = new Set([from]);
  for (const id of seen) {
    if (id === to) return true;
    for (const wire of program.wires) if (wire.from === id) seen.add(wire.to);
  }
  return false;
}

/** Wire `from` into the first free port of `to` (a union takes any number), or the reason it cannot be wired. */
export function connect(program: GkqlProgram, from: string, to: string, language = gkqlLanguage): GkqlProgram | string {
  const target = program.verbs.find((verb) => verb.id === to);
  if (!target || !program.verbs.some((verb) => verb.id === from)) return "choose two operations of this program";
  const ports = language.nodes.get(target.verb)?.ports ?? [];
  if (!ports.length) return `${to} reads no other operation`;
  if (!sourcesFor(program, to, language).some((verb) => verb.id === from)) return `${from} cannot feed ${to}: it is an output or reads from ${to}`;
  const count = (port: string) => program.wires.filter((wire) => wire.to === to && wirePort(wire) === port).length;
  const port = (ports.find((p) => count(p.name) < (p.min ?? 1)) ?? ports.find((p) => p.many || !count(p.name)))?.name;
  if (!port) return `every input of ${to} is connected; change one in the Operation panel`;
  const next = rewire(program, to, port, from, undefined, language);
  return next === program ? `${from} already feeds ${to} on ${port}.` : next;
}

/** Remove a verb (with its wires) or a wire, named as a focus. */
export function removeFocus(program: GkqlProgram, focus: string): GkqlProgram {
  if (focus.startsWith("verb:")) return removeVerb(program, focus.slice(5));
  return { ...program, wires: program.wires.filter((wire) => wireFocus(wire, program) !== focus) };
}

/** The [start, end) of verb `id`'s object in the program text, or null. */
export function spanOf(text: string, id: string): [number, number] | null {
  text = jsonText(text);
  const name = new RegExp(`"id"\\s*:\\s*${JSON.stringify(id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).exec(text);
  if (!name) return null;
  const opens: number[] = [];
  let start = -1;
  for (let i = 0, inString = false; i < text.length; i++) {
    const c = text[i];
    if (inString) { if (c === "\\") i++; else if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === "{") opens.push(i);
    else if (c === "}") {
      const open = opens.pop()!;
      if (start === open) return [open, i + 1];
    }
    if (i === name.index) start = opens.at(-1) ?? -1;
  }
  return null;
}

/** The verb whose object holds offset `at` of the text, or null. */
export function verbAt(text: string, program: GkqlProgram, at: number): string | null {
  let best: { id: string; size: number } | null = null;
  for (const verb of program.verbs) {
    const span = spanOf(text, verb.id);
    if (span && span[0] <= at && at < span[1] && (!best || span[1] - span[0] < best.size)) best = { id: verb.id, size: span[1] - span[0] };
  }
  return best?.id ?? null;
}

export const VERB_WIDTH = 150;
export const VERB_HEIGHT = 58;
type Card = { verb: GkqlVerb; x: number; y: number };

/** Lay out input-to-output; a card the author moved keeps its place. Unchecked drafts with cycles still give each operation a position. */
export function layoutGkql(program: GkqlProgram, moved: Readonly<Record<string, { x: number; y: number }>> = {}, language = gkqlLanguage) {
  const parents = new Map(program.verbs.map((verb) => [verb.id, [] as string[]]));
  for (const wire of program.wires) if (parents.has(wire.from)) parents.get(wire.to)?.push(wire.from);
  const depths = new Map<string, number>();
  const pending = new Set(parents.keys());
  for (let progressed = true; progressed && pending.size > 0;) {
    progressed = false;
    for (const id of pending) {
      const inputs = parents.get(id) ?? [];
      if (inputs.some((parent) => !depths.has(parent))) continue;
      depths.set(id, Math.max(-1, ...inputs.map((parent) => depths.get(parent)!)) + 1);
      pending.delete(id);
      progressed = true;
    }
  }
  const byId = new Map<string, Card>();
  const levels = new Map<number, number>();
  const last = Math.max(0, ...depths.values());
  const cards = program.verbs.map((verb) => {
    const column = depths.get(verb.id) ?? last + 1;
    const row = levels.get(column) ?? 0;
    levels.set(column, row + 1);
    const card = { verb, ...(moved[verb.id] ?? { x: 12 + column * 208, y: 12 + row * 82 }) };
    byId.set(verb.id, card);
    return card;
  });
  const wires = program.wires.flatMap((wire) => {
    const from = byId.get(wire.from), to = byId.get(wire.to);
    if (!from || !to) return [];
    const a = from.x + VERB_WIDTH, b = to.x - 5;
    const ay = from.y + VERB_HEIGHT / 2;
    const ports = portsFor(to.verb.verb, language);
    const port = ports.indexOf(wirePort(wire));
    const by = to.y + VERB_HEIGHT / 2 + (port < 0 ? 0 : (port - (ports.length - 1) / 2) * Math.min(16, 44 / ports.length));
    const mid = (a + b) / 2;
    return [{ wire, d: `M${a},${ay} C${mid},${ay} ${mid},${by} ${b},${by}` }];
  });
  return {
    cards, wires,
    width: Math.max(184, ...cards.map((card) => card.x + VERB_WIDTH + 12)),
    height: Math.max(92, ...cards.map((card) => card.y + VERB_HEIGHT + 12)),
  };
}
