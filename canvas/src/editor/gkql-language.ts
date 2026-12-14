export type VerbGroup = "input" | "transform" | "aggregate" | "output";
export type Fields = Readonly<Record<string, FieldSpec>>;
export type FieldSpec = {
  label: string;
  initial?: unknown;
  optional?: boolean;
  hint?: string;
  excludes?: string;
} & (
  | { kind: "text"; suggest?: "column" | "ontology" | "rows" | "identity" | "relationship" | "rule" | "policy" | "property" }
  | { kind: "select"; options: readonly string[] }
  | { kind: "input"; accepts: "ontology" | "rows" }
  | { kind: "number"; integer?: boolean; min?: number; max?: number }
  | { kind: "boolean" | "literal" | "table" }
  | { kind: "expression"; mode?: "aggregate" | "observe" | "identity" | "node" | "nodeArgument" | "create" | "literal" }
  | { kind: "drawing"; mode: "match" | "nodes" | "edges" }
  | { kind: "record"; fields: Fields }
  | { kind: "map" | "list"; item: FieldSpec; min?: number }
);

export interface GkqlNodePlugin {
  verb: string;
  group: VerbGroup;
  description: string;
  ports: readonly { name: string; min?: number; many?: boolean }[];
  fields: Fields;
  policy?: { port: string; field: string; names: string; values: string };
}

export type Signatures = Readonly<Record<string, number | "many">>;
export interface GkqlPlugin {
  version?: 1;
  program?: Fields;
  nodes?: readonly GkqlNodePlugin[];
  functions?: Signatures;
  aggregates?: Signatures;
  observations?: Signatures;
}

export interface GkqlLanguage {
  program: Fields;
  nodes: ReadonlyMap<string, GkqlNodePlugin>;
  functions: Signatures;
  aggregates: Signatures;
  observations: Signatures;
}

function checkField(path: string, field: FieldSpec): void {
  const invalid = () => new Error(`Invalid GKQL control for ${path}.`);
  if (!field?.label) throw invalid();
  switch (field.kind) {
    case "record":
      if (!field.fields) throw invalid();
      for (const [name, child] of Object.entries(field.fields)) checkField(`${path}.${name}`, child);
      break;
    case "list": case "map":
      if (field.min !== undefined && (!Number.isSafeInteger(field.min) || field.min < 0)) throw invalid();
      checkField(path + "[]", field.item);
      break;
    case "select": if (!Array.isArray(field.options) || !field.options.length || field.options.some((x) => typeof x !== "string")) throw invalid(); break;
    case "drawing": if (!["match", "nodes", "edges"].includes(field.mode)) throw invalid(); break;
    case "input": if (!["ontology", "rows"].includes(field.accepts)) throw invalid(); break;
    case "number": if (field.min !== undefined && field.max !== undefined && field.min > field.max) throw invalid(); break;
    case "expression": if (field.mode && !["aggregate", "observe", "identity", "node", "create", "literal", "nodeArgument"].includes(field.mode)) throw invalid(); break;
    case "text": case "boolean": case "literal": case "table": break;
    default: throw invalid();
  }
}

export function composeGkql(...plugins: GkqlPlugin[]): GkqlLanguage {
  const nodes = new Map<string, GkqlNodePlugin>();
  const program: Record<string, FieldSpec> = Object.create(null);
  const functions: Record<string, number | "many"> = {}, aggregates: typeof functions = {}, observations: typeof functions = {};
  for (const plugin of plugins) {
    if (plugin.version !== undefined && plugin.version !== 1) throw new Error("Unsupported GKQL plugin version.");
    for (const [key, field] of Object.entries(plugin.program ?? {})) {
      if (Object.hasOwn(program, key) || ["graph", "verbs", "wires"].includes(key)) throw new Error(`Duplicate or reserved program field "${key}".`);
      checkField(key, field);
      program[key] = field;
    }
    for (const node of plugin.nodes ?? []) {
      if (!node.verb || nodes.has(node.verb)) throw new Error(`Duplicate or empty GKQL operation "${node.verb}".`);
      const names = new Set<string>();
      for (const port of node.ports) {
        const min = port.min ?? 1;
        if (!port.name || names.has(port.name) || !Number.isSafeInteger(min) || min < 0 || (!port.many && min > 1))
          throw new Error(`Invalid input port "${port.name}" on ${node.verb}.`);
        names.add(port.name);
      }
      if (node.policy && !names.has(node.policy.port)) throw new Error(`Missing policy port on ${node.verb}.`);
      if (Object.hasOwn(node.fields, "verb") || Object.hasOwn(node.fields, "id")) throw new Error(`Reserved field on ${node.verb}.`);
      if (!["input", "transform", "aggregate", "output"].includes(node.group) || !node.description)
        throw new Error(`Check the group and description of ${node.verb}.`);
      for (const [key, field] of Object.entries(node.fields)) checkField(`${node.verb}.${key}`, field);
      nodes.set(node.verb, node);
    }
    for (const name of ["functions", "aggregates", "observations"] as const) {
      const signatures = { functions, aggregates, observations }[name];
      const pack = plugin[name];
      for (const [fn, count] of Object.entries(pack ?? {})) {
        if (!fn || Object.hasOwn(signatures, fn) || (count !== "many" && (!Number.isSafeInteger(count) || count < 0)))
          throw new Error(`Invalid or duplicate GKQL function "${fn}" in ${name}.`);
        Object.defineProperty(signatures, fn, { value: count, enumerable: true });
      }
    }
  }
  return { nodes, functions, aggregates, observations, program };
}

export function initialField(field: FieldSpec, language = gkqlLanguage): unknown {
  if (field.initial !== undefined) return JSON.parse(JSON.stringify(field.initial));
  switch (field.kind) {
    case "record": return initialFields(field.fields, language);
    case "list": return [];
    case "map": return {};
    case "select": return field.options[0];
    case "boolean": return false;
    case "number": return field.min ?? 0;
    case "expression": {
      if (field.mode === "identity") return { identity: "", args: [] };
      if (field.mode === "literal") return { lit: "" };
      if (field.mode !== "aggregate" && field.mode !== "observe") return { ref: "" };
      const signatures = field.mode === "aggregate" ? language.aggregates : language.observations;
      const fn = Object.keys(signatures)[0] ?? "count";
      const arity = signatures[fn] ?? 0;
      return { fn, args: Array.from({ length: arity === "many" ? 2 : arity }, () => ({ ref: "" })) };
    }
    case "drawing": return field.mode === "edges" ? { nodes: [], edges: [] } : { nodes: [] };
    case "table": return { columns: { name: "Text" }, rows: [] };
    default: return "";
  }
}

export const initialFields = (fields: Fields, language = gkqlLanguage): Record<string, unknown> => Object.fromEntries(Object.entries(fields)
  .filter(([, f]) => !f.optional || f.initial !== undefined).map(([key, field]) => [key, initialField(field, language)]));

export const valueKinds = ["Text", "Integer", "Decimal", "Boolean"] as const;

const { "./gkql-plugins/core.json": builtins, ...installed } = import.meta.glob<GkqlPlugin>("./gkql-plugins/*.json", { eager: true, import: "default" });
export const coreGkql = builtins;
export const gkqlLanguage = composeGkql(coreGkql, ...Object.values(installed));
export const programFields = gkqlLanguage.program;
