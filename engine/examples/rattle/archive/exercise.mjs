export const reference = name => ({ ref: name });
export const literal = value => ({ lit: value });
export const call = (name, ...values) => ({ fn: name, args: values });
export const key = (type, tag) => ({ identity: type.toLowerCase(), args: [tag] });
export const fields = (prefix, ...names) => Object.fromEntries(names.map(name => [name, reference(prefix + name)]));
export const text = value => JSON.stringify(value, null, 2) + "\n";

export function projection(graph, inputs) {
  const program = { graph, ontology: "rattle", inputs: inputs.map(name => name.endsWith("Row")
    ? { name, rows: "rattle." + name } : { name, ontology: "rattle" }), parameters: [], verbs: [], wires: [] };
  const ingest = program.inputs.some(input => input.rows);
  function add(id, verb, settings, ...upstream) {
    const sink = ["nodes", "edges", "link"].includes(verb);
    program.verbs.push({ id, verb, ...ingest && sink ? { rule: id } : {}, ...settings });
    upstream.forEach((from, i) => {
      const port = verb === "join" ? i ? "right" : "left" : i && verb === "fold" ? "policy" : i && verb === "fixpoint" ? "edges" : null;
      program.wires.push({ from, to: id, ...port && { port } });
    });
    return id;
  }
  const rows = name => add("read" + name, "rows", { source: name });
  const match = (id, graph, label, variable = "a") => add(id, "graph-match", { graph, pattern: { nodes: [{ var: variable, label }] } });
  const pair = (id, graph, from, label, to) => add(id, "graph-match", { graph, pattern: {
    nodes: [{ var: "a", label: from }, { var: "b", label: to }], edges: [{ var: "e", label, from: "a", to: "b" }],
  } });
  const node = (id, source, label, props, identity = key(label, props.tag)) =>
    add(id, "nodes", { target: { nodes: [{ var: "n", label, id: identity, props }] } }, source);
  const edge = (id, source, from, left, label, to, right, props = {}) => add(id, "edges", { target: {
    nodes: [{ var: "u", label: from, id: key(from, left) }, { var: "v", label: to, id: key(to, right) }],
    edges: [{ var: "e", label, from: "u", to: "v", props }],
  } }, source);
  const project = (id, source, columns) => add(id, "project", { columns }, source);
  const where = (id, source, condition) => add(id, "where", { condition }, source);
  const summarize = (id, source, by, aggregates) => add(id, "summarize", { by, aggregates }, source);
  const join = (id, l, r, left, right) => add(id, "join", { kind: "inner", on: [{ left, right }] }, l, r);
  return { program, add, rows, match, pair, node, edge, project, where, summarize, join };
}

export const time = minute => new Date(Date.UTC(2026, 0, 1, 6, minute)).toISOString().replace(".000Z", "Z");
export const change = (source, key, values) => ({ source, key, values });
export const cut = (minute, ...records) => ({ time: time(minute), records });
export const entity = (type, tag, props = {}) => ({ type, tag, properties: { tag, ...props } });
export const relation = (type, source, target, properties = {}) => ({ type, tag: source + " to " + target, source, target, properties });

export function history(cuts) {
  const state = new Map();
  return cuts.map(({ time, records }) => {
    for (const row of records) {
      const id = row.source + "/" + row.key;
      if (!row.values) state.delete(id);
      else if (JSON.stringify(row.values) !== JSON.stringify(state.get(id)?.values)) state.set(id, { ...row, received: time });
    }
    const active = [...state.values()];
    return { time, active, rows: source => active.filter(r => r.source === source).map(r => r.values) };
  });
}
