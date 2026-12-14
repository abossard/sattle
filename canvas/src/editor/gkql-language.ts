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
  | { kind: "expression"; mode?: "aggregate" | "observe" | "identity" | "node" | "create" | "delete" }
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
  policyPort?: string;
}

export type Signatures = Readonly<Record<string, number | "many">>;
export interface GkqlPlugin {
  nodes?: readonly GkqlNodePlugin[];
  functions?: Signatures;
  aggregates?: Signatures;
  observations?: Signatures;
}

export interface GkqlLanguage {
  nodes: ReadonlyMap<string, GkqlNodePlugin>;
  functions: Signatures;
  aggregates: Signatures;
  observations: Signatures;
}

export function composeGkql(...plugins: GkqlPlugin[]): GkqlLanguage {
  const nodes = new Map<string, GkqlNodePlugin>();
  const functions: Record<string, number | "many"> = {}, aggregates: typeof functions = {}, observations: typeof functions = {};
  for (const plugin of plugins) {
    for (const node of plugin.nodes ?? []) {
      if (!node.verb || nodes.has(node.verb)) throw new Error(`Duplicate or empty GKQL operation "${node.verb}".`);
      const names = new Set<string>();
      for (const port of node.ports) {
        const min = port.min ?? 1;
        if (!port.name || names.has(port.name) || !Number.isSafeInteger(min) || min < 0 || (!port.many && min > 1))
          throw new Error(`Invalid input port "${port.name}" on ${node.verb}.`);
        names.add(port.name);
      }
      if (node.policyPort && !names.has(node.policyPort)) throw new Error(`Missing policy port on ${node.verb}.`);
      if (Object.hasOwn(node.fields, "verb") || Object.hasOwn(node.fields, "id")) throw new Error(`Reserved field on ${node.verb}.`);
      nodes.set(node.verb, node);
    }
    for (const [name, signatures] of Object.entries({ functions, aggregates, observations })) {
      const pack = plugin[name as keyof typeof plugin] as Signatures | undefined;
      for (const [fn, count] of Object.entries(pack ?? {})) {
        if (!fn || Object.hasOwn(signatures, fn) || (count !== "many" && (!Number.isSafeInteger(count) || count < 0)))
          throw new Error(`Invalid or duplicate GKQL function "${fn}" in ${name}.`);
        Object.defineProperty(signatures, fn, { value: count, enumerable: true });
      }
    }
  }
  return { nodes, functions, aggregates, observations };
}

export function initialField(field: FieldSpec): unknown {
  if (field.initial !== undefined) return JSON.parse(JSON.stringify(field.initial));
  switch (field.kind) {
    case "record": return initialFields(field.fields);
    case "list": return [];
    case "map": return {};
    case "select": return field.options[0];
    case "boolean": return false;
    case "number": return field.min ?? 0;
    case "expression": return field.mode === "identity" ? { identity: "", args: [] } : { ref: "" };
    case "drawing": return field.mode === "edges" ? { nodes: [], edges: [] } : { nodes: [] };
    case "table": return { columns: { name: "Text" }, rows: [] };
    default: return "";
  }
}

export const initialFields = (fields: Fields) => Object.fromEntries(Object.entries(fields)
  .filter(([, f]) => !f.optional || f.initial !== undefined).map(([key, field]) => [key, initialField(field)]));

const input = [{ name: "in" }];
const graph = { kind: "input", label: "Source graph", accepts: "ontology" } as const;
const rule = { kind: "text", label: "Rule", optional: true, suggest: "rule" } as const;
const column = (label: string): FieldSpec => ({ kind: "text", label, suggest: "column" });
const duration = (label: string, optional = true): FieldSpec => ({ kind: "text", label, hint: "Use ms, s, m or h.", optional });
const text = (label: string): FieldSpec => ({ kind: "text", label });
const strings = (label: string, item: string): FieldSpec => ({ kind: "list", label, item: column(item) });
const expressions = (label: string, item: string): FieldSpec => ({ kind: "map", label, item: { kind: "expression", label: item } });
const columns = expressions("Columns", "Column");
const ruleFields: Fields = {
  name: text("Rule name"), description: { ...text("Rule description"), optional: true },
  accept: { kind: "list", label: "Accepted changes", item: { kind: "select", label: "Change", options: ["create", "delete"] }, optional: true },
  update: { kind: "list", label: "Editable properties", item: { kind: "text", label: "Property", suggest: "property" }, optional: true },
  create: { kind: "record", label: "Create", optional: true, fields: {
    key: { kind: "text", label: "Key", suggest: "identity" },
    set: { kind: "map", label: "Initial properties", optional: true, item: { kind: "expression", mode: "create", label: "Property" } },
  } },
  delete: { kind: "record", label: "Delete", optional: true, fields: {
    set: { kind: "map", label: "Properties to set", item: { kind: "expression", mode: "delete", label: "Property", initial: { lit: "" } } },
  } },
};

export const valueKinds = ["Text", "Integer", "Decimal", "Boolean"] as const;
export const programFields: Fields = {
  description: { ...text("Description"), optional: true },
  ontology: { kind: "text", label: "Output ontology", suggest: "ontology" },
  history: { kind: "number", label: "History", integer: true, min: 0, optional: true },
  inputs: { kind: "list", label: "Inputs", item: { kind: "record", label: "Input", initial: { name: "", ontology: "" }, fields: {
    name: text("Input name"),
    ontology: { kind: "text", label: "Graph ontology", suggest: "ontology", optional: true, excludes: "rows" },
    rows: { kind: "text", label: "Row type", suggest: "rows", optional: true, excludes: "ontology" },
    time: { ...text("Time column"), optional: true }, lateness: duration("Lateness"),
  } } },
  parameters: { kind: "list", label: "Parameters", item: { kind: "record", label: "Parameter", fields: {
    name: text("Parameter name"), kind: { kind: "select", label: "Parameter type", options: valueKinds },
    default: { kind: "literal", label: "Default", optional: true },
  } } },
  rules: { kind: "list", label: "Rules", optional: true, item: { kind: "record", label: "Rule", fields: ruleFields } },
};

export const coreGkql: GkqlPlugin = {
  functions: {
    "==": 2, "!=": 2, "<": 2, "<=": 2, ">": 2, ">=": 2, and: "many", or: "many", not: 1, iff: 3, coalesce: "many",
    startswith: 2, endswith: 2, contains: 2, concat: "many", lower: 1, trim: 1,
    "+": 2, "-": 2, "*": 2, "/": 2, negate: 1, todecimal: 1, round: 2, toint: 1, isnotnull: 1, rate: 1, shift: 2, id: 1,
  },
  aggregates: { count: 0, countif: 1, count_distinct: 1, sum: 1, min: 1, max: 1, avg: 1, arg_max: 2, arg_min: 2, percentile: 2 },
  observations: { count: 1, min: 1, max: 1 },
  nodes: [
    { verb: "graph-match", group: "input", description: "Find connected nodes and relationships in a graph.", ports: [],
      fields: { graph, pattern: { kind: "drawing", label: "Match pattern", mode: "match" } } },
    { verb: "rows", group: "input", description: "Read rows from an input.", ports: [],
      fields: { source: { kind: "input", label: "Source rows", accepts: "rows" } } },
    { verb: "values", group: "input", description: "Make a table of constant values.", ports: [], fields: { values: { kind: "table", label: "Table" } } },
    { verb: "where", group: "transform", description: "Keep rows that meet the condition.", ports: input,
      fields: { condition: { kind: "expression", label: "Condition", initial: { lit: true } } } },
    { verb: "project", group: "transform", description: "Keep only the columns you specify.", ports: input, fields: { columns } },
    { verb: "extend", group: "transform", description: "Add calculated columns to each row.", ports: input, fields: { columns } },
    { verb: "distinct", group: "transform", description: "Keep one copy of each row.", ports: input, fields: {} },
    { verb: "retain", group: "transform", description: "Keep rows within a time interval.", ports: input, fields: {
      retain: { kind: "record", label: "Retention", initial: { time: "time", age: "24h" }, fields: { time: column("Time column"), age: duration("Age", false) } },
    } },
    { verb: "traverse", group: "transform", description: "Follow a relationship within the specified distance.", ports: input, fields: {
      graph, traverse: { kind: "record", label: "Traversal", fields: {
        edge: { kind: "text", label: "Relationship type", suggest: "relationship" }, from: column("Start column"), to: text("Result column"),
        direction: { kind: "select", label: "Direction", options: ["out", "in", "either"] },
        min: { kind: "number", label: "Minimum depth", initial: 1, integer: true, min: 0, max: 64 },
        max: { kind: "number", label: "Maximum depth", integer: true, min: 1, max: 64 },
      } },
    } },
    { verb: "union", group: "aggregate", description: "Combine two or more inputs with the same columns.", ports: [{ name: "in", many: true, min: 2 }], fields: {} },
    { verb: "join", group: "aggregate", description: "Match equal keys from two inputs.", ports: [{ name: "left" }, { name: "right" }], fields: {
      kind: { kind: "select", label: "Join type", options: ["inner"] },
      on: { kind: "list", label: "Join keys", min: 1, item: { kind: "record", label: "Key pair", fields: { left: column("Left column"), right: column("Right column") } } },
    } },
    { verb: "summarize", group: "aggregate", description: "Group rows and calculate one result per group.", ports: input, fields: {
      by: expressions("Group by", "Key"),
      aggregates: { kind: "map", label: "Aggregates", initial: { count: { fn: "count", args: [] } }, item: { kind: "expression", label: "Aggregate", mode: "aggregate", initial: { fn: "count", args: [] } } },
    } },
    { verb: "window", group: "aggregate", description: "Divide rows into time windows.", ports: input, fields: {
      window: { kind: "record", label: "Window", initial: { time: "time", period: "60s" }, fields: { time: column("Time column"), period: duration("Period", false), hop: duration("Hop") } },
    } },
    { verb: "series", group: "aggregate", description: "Read measurements for an element over time.", ports: input, fields: {
      graph, series: { kind: "record", label: "Series", initial: { element: "", property: "", lookback: "1h" }, fields: {
        element: column("Element column"), property: { kind: "text", label: "Property", suggest: "property", optional: true, excludes: "properties" },
        properties: { kind: "list", label: "Properties", optional: true, excludes: "property", item: { kind: "text", label: "Property", suggest: "property" } },
        lookback: duration("Lookback", false), freshness: duration("Freshness"), fill: { kind: "number", label: "Fill", optional: true }, lateness: duration("Lateness"),
      } },
    } },
    { verb: "fold", group: "aggregate", description: "Update a state at the end of each window.", ports: [...input, { name: "policy" }], policyPort: "policy", fields: {
      fold: { kind: "record", label: "State transitions", initial: {
        by: [], observe: { v: { fn: "max", args: [{ ref: "value" }] } }, policy: ["above"],
        state: { state: { start: { lit: "off" }, next: { fn: "iff", args: [{ fn: ">=", args: [{ ref: "v" }, { ref: "above" }] }, { lit: "on" }, { lit: "off" }] } } }, show: "state",
      }, fields: {
        by: strings("Group by", "Key"), policy: strings("Policy columns", "Policy column"),
        observe: { kind: "map", label: "Observations", optional: true, item: { kind: "expression", label: "Observation", mode: "observe", initial: { fn: "count", args: [{ ref: "" }] } } },
        state: { kind: "map", label: "State fields", item: { kind: "record", label: "State", fields: {
          start: { kind: "expression", label: "Start", initial: { lit: "" } }, next: { kind: "expression", label: "Next" },
        } } }, show: text("State to show"),
      } },
    } },
    { verb: "fixpoint", group: "aggregate", description: "Propagate ordered values until they stop changing.", ports: [...input, { name: "edges" }], fields: {
      fixpoint: { kind: "record", label: "Propagation", fields: {
        key: column("Key column"), value: column("Value column"), order: { kind: "list", label: "Order", item: { kind: "literal", label: "Value" } },
        edges: { kind: "record", label: "Edge columns", fields: { from: column("From"), to: column("To") } },
        through: { kind: "record", label: "Through", optional: true, fields: {
          by: column("Edge key"), maps: { kind: "map", label: "Mappings", item: { kind: "list", label: "Mapping", item: { kind: "literal", label: "Image" } } },
        } },
      } },
    } },
    { verb: "nodes", group: "output", description: "Create a node or add properties to a node.", ports: input,
      fields: { rule, target: { kind: "drawing", label: "Build output", mode: "nodes" } } },
    { verb: "edges", group: "output", description: "Write a relationship between two nodes.", ports: input,
      fields: { rule, target: { kind: "drawing", label: "Build output", mode: "edges" } } },
    { verb: "link", group: "output", description: "Associate two identities under an equivalence policy.", ports: input, fields: {
      rule, link: { kind: "record", label: "Identity link", fields: {
        policy: { kind: "text", label: "Policy", suggest: "policy" },
        left: { kind: "expression", mode: "identity", label: "Left identity" }, right: { kind: "expression", mode: "identity", label: "Right identity" },
        confidence: { kind: "number", label: "Confidence", initial: 1, min: 0, max: 1 },
      } },
    } },
  ],
};

const installed = import.meta.glob<GkqlPlugin>("./gkql-plugins/*.json", { eager: true, import: "default" });
export const gkqlLanguage = composeGkql(coreGkql, ...Object.values(installed));
