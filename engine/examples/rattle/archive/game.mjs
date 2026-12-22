import { isDeepStrictEqual } from "node:util";
import { entityFromWire, relFromWire } from "../../../../canvas/src/core/wire.ts";
import { difference } from "../../../../canvas/examples/rattle/oracle.ts";
import { assessment } from "./assessment.mjs";
import { dispatch } from "./dispatch.mjs";
import { openEngine } from "./engine.mjs";
import { history, literal, projection, text } from "./exercise.mjs";
import { laboratory } from "./laboratory.mjs";
import { passengers } from "./passengers.mjs";
import { signals } from "./signals.mjs";

export function exercise({ visit, number, example }, hidden = false) {
  if (visit !== "tutorial") return assessment(number, visit, hidden);
  const chapter = number < 6 ? laboratory : [6, 7, 9].includes(number) ? passengers : number < 14 ? signals : dispatch;
  return chapter(number, example, hidden);
}

const properties = columns => Object.entries(columns).map(([name, spec]) => typeof spec === "string" ?
  { name, type: spec.replace(/\?$/, ""), ...spec.endsWith("?") && { optional: true } } : { name, ...spec });

function definitions(task, earlier) {
  const { types, sources, links = {}, ports, fixed = {}, inherited = {} } = task;
  const rows = Object.entries(sources).map(([name, cols]) => {
    const supplied = Object.keys(fixed).some(graph => ports[graph].includes(name));
    return { name, fields: properties({ ...cols, ...supplied && { $recordKey: "Text", $recordVersion: "Instant" } }) };
  });
  const entities = Object.entries(types).map(([name, cols]) => ({ name, properties: properties({ tag: "Text", ...cols }) }));
  const identities = entities.map(({ name }) => ({ name: name.toLowerCase(), type: name, components: properties({ tag: "Text" }) }));
  const relationships = Object.entries(links).map(([name, [from, to, props]]) => ({ name, from, to, properties: properties(props ?? {}) }));
  const model = { sources: rows.map(({ name }) => ({ name, adapter: "record", rows: name })), entities, identities, relationships };
  const all = { ...ports, clock: ["ClockRow"] };
  const programs = {}, editable = [];
  for (const [name, inputs] of Object.entries(all)) {
    const prior = inherited[name];
    const empty = projection(name, inputs);
    const source = inputs.find(input => input.endsWith("Row"));
    if (source && !fixed[name] && prior === undefined) {
      const none = empty.where("empty", empty.rows(source), literal(false));
      empty.node("emptyResult", none, "ArchiveTime", { tag: literal("clock") });
    }
    programs[name] = fixed[name] ?? (prior !== undefined ? earlier.get(prior)[name] : empty.program);
    if (!(name in fixed) && prior === undefined && name !== "clock") editable.push(name);
  }
  const module = {
    module: "rattle", version: "1.0.0",
    rows: [...rows, { name: "ClockRow", fields: properties({ tick: "Integer" }) }],
    space: {
      name: "rattle",
      sources: [...model.sources, { name: "ClockRow", adapter: "record", rows: "ClockRow" }],
      graphs: Object.entries(all).map(([name, inputs], i) => ({
        name, projection: name, master: i === 0, inputs: Object.fromEntries(inputs.map(s => [s, s])),
      })),
    },
    entities: [...entities, { name: "ArchiveTime", properties: properties({ tag: "Text" }) }],
    identities: [...identities, ...task.domains ?? [], { name: "archivetime", type: "ArchiveTime", components: properties({ tag: "Text" }) }],
    relationships, equivalences: task.equivalences,
  };
  return { module, programs, cuts: task.cuts, model, editable };
}

function authored(defs, files, checking) {
  const result = {};
  if (files.model !== undefined) {
    if (!files.model.trim()) throw new Error("Define the model first. Connect the two sources and add the types.");
    const { sources, entities, identities, relationships } = JSON.parse(files.model);
    if (![sources, entities, identities, relationships].every(Array.isArray))
      throw new Error("The model needs four lists. Check sources, entities, identities and relationships.");
    const fixed = defs.module.space;
    const space = { ...fixed, sources: [...sources, fixed.sources.at(-1)] };
    result.model = text({ ...defs.module, space, entities: [...entities, defs.module.entities.at(-1)],
      identities: [...identities, defs.module.identities.at(-1)], relationships });
  }
  for (const name of defs.editable) {
    const source = files[name];
    if (checking && !source?.trim()) throw new Error("Write the " + name + " projection.");
    result[name] = source?.trim() ? source : text(defs.programs[name]);
  }
  return result;
}

function program(source) {
  return JSON.parse(source.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, token => token.startsWith("/") ? " " : token));
}

function missingSkills(files, required) {
  const used = new Set();
  for (const [name, source] of Object.entries(files)) {
    if (name === "model") continue;
    const { verbs, wires } = program(source);
    const connected = new Set(verbs.filter(v => ["nodes", "edges", "link"].includes(v.verb)).map(v => v.id));
    for (const id of connected) for (const w of wires) if (w.to === id) connected.add(w.from);
    for (const v of verbs) if (connected.has(v.id)) {
      used.add(v.verb);
      for (const agg of Object.values(v.aggregates ?? {})) used.add(agg.fn);
    }
  }
  return required.filter(verb => !used.has(verb));
}

function result(view) {
  return view.graphs.filter(g => g.id !== "clock").map(({ id, snapshot, digest, writes, lineage }) => ({
    id, digest, writes, lineage, entities: snapshot.extent.entities.map(entityFromWire), relationships: snapshot.extent.relationships.map(relFromWire),
  }));
}

async function inspect(task, engine, target) {
  const expectedGraphs = history(task.cuts).map((state, index) => task.expected(state, index, target));
  const names = [...new Set(expectedGraphs.flatMap(answer => Object.keys(answer)))];
  const frames = await engine.history(names);
  for (const [index, answers] of expectedGraphs.entries()) {
    const graphs = result(frames[index]);
    for (const [name, expected] of Object.entries(answers)) {
      const graph = graphs.find(g => g.id === name);
      const issue = graph ? await difference(expected, graph, true) : "The graph is absent.";
      if (issue) return { index, graph: name, issue };
    }
  }
}

export async function openGame(selection, earlier) {
  const { number, visit, example } = selection;
  const test = visit !== "tutorial";
  const task = exercise(selection);
  const { title, sender, letter, requirements, steps, prediction, cuts, proof, debrief, ports, initial = {}, required = [] } = task;
  const missing = Object.entries(task.inherited ?? {}).filter(([name, previous]) => !earlier.get(previous)?.[name]);
  if (missing.length) {
    const info = {
      title, sender, letter, requirements, cuts, ports, sources: task.sources, types: task.types, links: task.links,
      records: history(cuts).map(state => state.active), missing, files: {},
    };
    return { info, handle() { throw new Error("Complete the earlier cases before you check this rule."); }, async close() {} };
  }
  const defs = definitions(task, earlier);
  const files = Object.fromEntries(defs.editable.map(name => [name, initial[name] ? text(initial[name]) : ""]));
  if (task.model) {
    const model = structuredClone(defs.model);
    if (test) files.model = "";
    else {
      if (!example) model.entities[0].properties = model.entities[0].properties.filter(p => p.name !== "symbol");
      files.model = text(model);
    }
  }
  const engine = await openEngine(defs, !!proof?.publish);
  const prior = history(cuts);
  const info = {
    title, sender, letter, requirements, cuts, ports, files, prediction,
    steps: example || !test && number < 5 ? steps : undefined,
    sources: task.sources, types: task.types, links: task.links, domains: task.domains, equivalences: task.equivalences,
    proof: proof && { question: proof.question, debug: !!proof.debug, choices: proof.choices, publish: !!proof.publish },
    records: prior.map(({ active }) => active),
  };
  let solved, evidenceAtCheck, lastAction, traced = false, release = 0;
  const actions = ["compare", "publish", "restart", "restore"];

  async function handle({ action, index, draft, evidence, rowLimit }) {
    const complete = () => {
      if (!example) earlier.set(number, solved);
      return { passed: true, steps: test ? undefined : steps, debrief };
    };
    if (actions.includes(action)) {
      if (!proof?.publish || !solved || !isDeepStrictEqual(draft, solved) || !isDeepStrictEqual(evidence, evidenceAtCheck))
        throw new Error("Check the current draft and the selected records before you continue.");
      if (action === actions[release - 1]) return lastAction;
      if (action !== actions[release]) throw new Error("Follow the publication steps in order.");
      const response = await engine[action]();
      if (action === "restore") await engine.store(authored(defs, solved, true));
      lastAction = action === "compare"
        ? { comparison: response.graphs.filter(g => g.id !== "clock").map(g => ({ graph: g.id, edits: g.diff.edits })) }
        : { receipt: response, ...action === "restore" && complete() };
      release++;
      return lastAction;
    }
    if (!Number.isInteger(index) || !cuts[index]) throw new Error("Select a recorded time.");
    if (!isDeepStrictEqual(Object.keys(files).sort(), Object.keys(draft).sort()) || !Object.values(draft).every(t => typeof t === "string"))
      throw new Error("Use the documents for this case.");
    if (solved && (!isDeepStrictEqual(draft, solved) || !isDeepStrictEqual(evidence, evidenceAtCheck))) {
      if (release > 1 && release < 4) throw new Error("Restore the previous version before you edit again.");
      solved = undefined;
      release = 0;
    }
    const docs = authored(defs, draft, action === "check");
    const { schemas, diagnostics } = await engine.store(docs);
    if (action === "trace") {
      const trace = await engine.preview(index, rowLimit);
      if (proof?.debug && index === proof.index && draft.report === files.report &&
        trace.graphs.some(g => g.operators?.some(op => op.name.startsWith(proof.debug.operation + "_") &&
          op.sample.some(row => row.cells.amount === String(proof.debug.amount))))) traced = true;
      return trace;
    }
    if (action === "preview") {
      const view = await engine.preview(index, 1000);
      return { graphs: result(view), scope: view.scope, schemas, diagnostics };
    }
    if (action !== "check") throw new Error("Select an archive action.");
    if (release > 1 && release < 4) throw new Error("Complete the publication steps before you check again.");
    release = 0;
    const failure = await inspect(task, engine);
    if (failure) return { failure };
    if (!test) {
      const missing = missingSkills(docs, required);
      if (missing.length) throw new Error("Use " + missing.join(", ") + " in a step that supplies the result.");
    }
    const targets = task.parameter && program(docs[task.graph]).parameters.filter(p => p.kind === "Text" && p.default === task.parameter.initial);
    if (targets && !targets.length) throw new Error("Add a Text parameter with the default value “" + task.parameter.initial + "”.");
    if (proof) {
      const record = cuts[proof.index].records.find(r => r.key === proof.key);
      if (!record || evidence?.index !== proof.index || evidence?.key !== record.key || evidence?.source !== record.source)
        throw new Error("Select the record at the revision that supports your answer.");
      if (proof.debug && (!traced || evidence.operation !== proof.debug.operation || evidence.amount !== String(proof.debug.amount)))
        throw new Error("Check the first incorrect row in Debug with the original rule. Give the operation and amount.");
      if (proof.missing && (evidence.conclusion !== "Unknown" || evidence.reason !== proof.missing))
        throw new Error("Check what the records can prove and which record would settle the question.");
    }
    if (!example) {
      const unseen = exercise(selection, true);
      const candidate = definitions(unseen, earlier);
      const judge = await openEngine(candidate);
      try {
        await judge.store(docs);
        if (await inspect(unseen, judge)) return { unseen: true };
        if (targets) {
          let matches = false;
          for (const target of targets) {
            const changed = structuredClone(candidate.module);
            const instance = changed.space.graphs.find(g => g.name === task.graph);
            instance.inputs[target.name] = literal(task.parameter.alternate);
            await judge.store({ model: text(changed) });
            if (!await inspect(unseen, judge, task.parameter.alternate)) { matches = true; break; }
          }
          if (!matches) return { failure: { index: 0, graph: task.graph, issue: "Changing the parameter did not change the selection. Check which value the condition reads." } };
        }
      } catch {
        throw new Error("Sattle could not check the new records. The answer has no score.");
      } finally { await judge.close(); }
    }
    solved = structuredClone(draft);
    evidenceAtCheck = structuredClone(evidence);
    return proof?.publish ? { readyToPublish: true } : complete();
  }
  return { info, handle, close: engine.close, get publishing() { return proof?.publish && solved && release < actions.length; } };
}
