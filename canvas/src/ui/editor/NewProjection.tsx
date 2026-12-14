// Create a projection and bind its inputs to graphs and sources in the space.
import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, MessageBar, MessageBarBody, Select, Spinner, Text, makeStyles, tokens } from "@fluentui/react-components";
import { Suspense, useState, type FormEvent } from "react";
import { moduleOfId } from "../../core/catalog";
import type { ProjectionFile } from "../../editor/service";
import { newProjection, PARAM_KINDS, type ProjectionSpec } from "../../editor/structures";
import { storeProjectionText } from "../../state/editor-effects";
import { runtime } from "../../state/runtime";
import { dispatch, useStore } from "../../state/store";
import { editorFor } from "./languages";

const useStyles = makeStyles({ row: { display: "flex", columnGap: tokens.spacingHorizontalS, alignItems: "end", flexWrap: "wrap" }, col: { display: "flex", flexDirection: "column", rowGap: tokens.spacingVerticalS },
  editor: { width: "95vw", maxWidth: "1440px" }, workspace: { height: "70vh" },
  group: { display: "flex", flexDirection: "column", alignItems: "start", rowGap: tokens.spacingVerticalS, border: "none", margin: 0, padding: 0 } });

export function NewProjectionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStyles();
  const ed = useStore((x) => x.editor);
  const session = runtime.session;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedSpace, setSpace] = useState("");
  const [selectedModule, setModule] = useState(ed.module);
  const [selectedOutput, setOutput] = useState("");
  // the graph is named like the projection until the person names it otherwise
  const [typedGraph, setTypedGraph] = useState<string | null>(null);
  const [selectedInputs, setInputs] = useState<ProjectionSpec["inputs"]>();
  const [params, setParams] = useState<ProjectionSpec["params"]>([]);
  const [rows, setRows] = useState<NonNullable<ProjectionSpec["rows"]>>([]);
  const [history, setHistory] = useState("");
  const [editing, setEditing] = useState<{ file: ProjectionFile; text: string; spec: ProjectionSpec }>();
  // why the projection cannot be made, shown when Create is pressed and cleared by the next change
  const [reason, setReason] = useState("");
  if (!session || !open) return null;
  if (editing) {
    const Editor = editorFor(editing.file.language);
    const saving = ed.phase.t === "ready" && ed.phase.work === "store";
    return <Dialog open onOpenChange={(_, d) => { if (!d.open && !saving) onClose(); }}>
      <DialogSurface className={s.editor}><DialogBody>
        <DialogTitle>New projection in {editing.spec.module}</DialogTitle>
        <DialogContent>
          <Text>Add an output operation with a rule. Select Check &amp; store to create the projection and bind its graph.</Text>
          <div className={s.workspace}>
            <Suspense fallback={<Spinner label="Loading the projection editor…" />}><Editor port={session.svc} catalog={session.catalog} file={editing.file} source={editing.text} store={async (text) => {
              const error = await storeProjectionText(editing.file.file, text, dispatch, editing.spec);
              if (!error && session === runtime.session) onClose();
              return error;
            }} /></Suspense>
          </div>
        </DialogContent>
        <DialogActions><Button disabled={saving} onClick={onClose}>Cancel</Button></DialogActions>
      </DialogBody></DialogSurface>
    </Dialog>;
  }
  const g = session.graph;
  const c = session.catalog;
  const modules = c.modules().filter((m) => m.name !== "sattle.kernel");
  const spaces = modules.flatMap((m) => c.children(m.id, "space").map((id) => ({ id, module: m, name: c.name(id) })));
  const matching = spaces.filter((s) => s.module.name === ed.module || s.module.imports.includes(ed.module));
  const owner = spaces.find((s) => s.module.name === selectedSpace)
    ?? matching.find((s) => s.name === runtime.ws?.info.id)
    ?? matching.find((s) => s.module.name === ed.module) ?? matching[0] ?? spaces[0];
  const space = owner?.id ?? "";
  const spaceModule = owner?.module.name ?? "";
  const projectionModules = modules.filter((m) => m.name === spaceModule || owner?.module.imports.includes(m.name));
  const module = projectionModules.find((m) => m.name === selectedModule)?.name ?? spaceModule;
  const available = new Set([module]);
  for (const name of available) for (const id of c.targets(`d:${name}`, "imports")) available.add(moduleOfId(id));
  const ontologies = modules.filter((m) => available.has(m.name));
  const output = selectedOutput || `d:${module}`;
  const spaceGraphs = c.children(space, "graph").map((id) => ({
    graph: c.name(id), ontology: c.targets(c.targets(id, "producedBy")[0], "outputOntology")[0] ?? "",
  })).filter((x) => !x.ontology || available.has(moduleOfId(x.ontology)));
  const master = c.targets(space, "master")[0];
  const initial = spaceGraphs.find((x) => master && x.graph === c.name(master)) ?? spaceGraphs[0];
  const inputs = selectedInputs ?? (initial ? [{ port: "master", ...initial }] : []);
  const sources = c.children(space, "source").filter((id) => !c.sources(id, "boundFrom").length)
    .map((source) => ({ source, rowType: c.targets(source, "provides")[0] }))
    .filter((x) => x.rowType && available.has(moduleOfId(x.rowType)));
  const kinds = Object.keys(PARAM_KINDS);
  const graphName = typedGraph ?? name;
  const upd = <T,>(list: T[], i: number, patch: Partial<T>, set: (l: T[]) => void) => set(list.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const create = (e: FormEvent) => {
    e.preventDefault();
    const spec: ProjectionSpec = { module, spaceModule, name, description, outputModule: output, graphName, inputs, params, rows, history };
    if (session.localText(spaceModule) !== undefined) { setReason(`Store the changes to ${spaceModule} before you create a projection.`); return; }
    const r = newProjection(g, spec, session.texts[spaceModule]);
    if (!r.ok) { setReason(r.reason); return; }
    if (rows.length) { setEditing({ spec, file: r.value.file, text: r.value.text }); return; }
    dispatch({ type: "editor/do", cmd: { t: "newProjection", spec } });
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose(); }}>
      <DialogSurface><form onSubmit={create} onChange={() => setReason("")}><DialogBody>
        <DialogTitle>New projection</DialogTitle>
        <DialogContent className={s.col}>
          <div className={s.row}>
            <Field label="Graph space" required><Select name="space" value={spaceModule} onChange={(_, d) => { setSpace(d.value); setOutput(""); setInputs(undefined); setRows([]); }}>
              {spaces.map((x) => <option key={x.id} value={x.module.name}>{x.name} ({x.module.name})</option>)}
            </Select></Field>
            <Field label="Projection module" required><Select name="module" value={module} onChange={(_, d) => { setModule(d.value); setOutput(""); setInputs(undefined); setRows([]); }}>
              {projectionModules.map((m) => <option key={m.id}>{m.name}</option>)}
            </Select></Field>
          </div>
          <div className={s.row}>
            <Field label="Name" required><Input name="name" value={name} onChange={(_, d) => setName(d.value)} autoComplete="off" spellCheck={false} /></Field>
            <Field label="Graph it produces in the space" required><Input name="graph" value={graphName} onChange={(_, d) => setTypedGraph(d.value)} autoComplete="off" spellCheck={false} /></Field>
            <Field label="History (inputs kept per element)" hint="Optional, a whole number"><Input name="history" inputMode="numeric" value={history} onChange={(_, d) => setHistory(d.value)} autoComplete="off" /></Field>
            <Field label="Output ontology" required><Select name="output" value={output} onChange={(_, d) => setOutput(d.value)}>{ontologies.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
          </div>
          <Field label="Description (optional)"><Input value={description} onChange={(_, d) => setDescription(d.value)} /></Field>
          <fieldset className={s.group}><legend><Text weight="semibold">Graph inputs</Text></legend>
          {inputs.map((i, n) => (
            <div key={n} className={s.row}>
              <Field label="Port"><Input value={i.port} onChange={(_, d) => upd(inputs, n, { port: d.value }, setInputs)} /></Field>
              <Field label="Fed by graph"><Select value={i.graph} onChange={(_, d) => upd(inputs, n, spaceGraphs.find((x) => x.graph === d.value)!, setInputs)}>{spaceGraphs.map((x) => <option key={x.graph}>{x.graph}</option>)}</Select></Field>
              <Field label="Expects ontology"><Select value={i.ontology} onChange={(_, d) => upd(inputs, n, { ontology: d.value }, setInputs)}>{!i.ontology && <option value="">(choose)</option>}{ontologies.filter((m) => !i.ontology || i.ontology === m.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
              <Button type="button" onClick={() => setInputs(inputs.filter((_, k) => k !== n))}>Remove</Button>
            </div>
          ))}
          <Button type="button" disabled={!initial} onClick={() => setInputs([...inputs, { port: "", ...initial }])}>Add graph input</Button>
          </fieldset>
          <fieldset className={s.group}><legend><Text weight="semibold">Row inputs</Text></legend>
          {rows.map((r, n) => (
            <div key={n} className={s.row}>
              <Field label="Port"><Input value={r.port} onChange={(_, d) => upd(rows, n, { port: d.value }, setRows)} /></Field>
              <Field label="Fed by source"><Select value={r.source} onChange={(_, d) => upd(rows, n, sources.find((x) => x.source === d.value)!, setRows)}>{sources.map((x) => <option key={x.source} value={x.source}>{c.name(x.source)}</option>)}</Select></Field>
              <Field label="Row type"><Input readOnly value={`${moduleOfId(r.rowType)}.${c.name(r.rowType)}`} /></Field>
              <Button type="button" onClick={() => setRows(rows.filter((_, k) => k !== n))}>Remove</Button>
            </div>
          ))}
          {sources.length ? <Button type="button" onClick={() => setRows([...rows, { port: "", ...sources[0] }])}>Add rows input</Button>
            : <Text size={200}>{initial ? "No unused source is available for this module." : "This module has no available input in this space. Select another module."}</Text>}
          </fieldset>
          <fieldset className={s.group}><legend><Text weight="semibold">Parameters</Text></legend>
          {params.map((p, n) => (
            <div key={n} className={s.row}>
              <Field label="Parameter"><Input value={p.port} onChange={(_, d) => upd(params, n, { port: d.value }, setParams)} /></Field>
              <Field label="Type"><Select value={p.kind} onChange={(_, d) => upd(params, n, { kind: d.value }, setParams)}>{kinds.map((k) => <option key={k} value={k}>{PARAM_KINDS[k]}</option>)}</Select></Field>
              <Field label="Default"><Input value={p.default ?? ""} onChange={(_, d) => upd(params, n, { default: d.value }, setParams)} /></Field>
              <Button type="button" onClick={() => setParams(params.filter((_, k) => k !== n))}>Remove</Button>
            </div>
          ))}
          <Button type="button" onClick={() => setParams([...params, { port: "", kind: "long" }])}>Add parameter</Button>
          </fieldset>
          <div aria-live="polite">{reason && <MessageBar intent="error"><MessageBarBody>{reason}</MessageBarBody></MessageBar>}</div>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" appearance="primary" disabled={!initial && !sources.length}>{rows.length ? "Edit projection" : "Create projection"}</Button>
        </DialogActions>
      </DialogBody></form></DialogSurface>
    </Dialog>
  );
}
