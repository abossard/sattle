import { Button, Field, MessageBar, MessageBarBody, Select, Text, makeStyles, tokens } from "@fluentui/react-components";
import { useState } from "react";
import { moduleOfId } from "../../core/catalog";
import { canEditGkqlStructure, readGkql, readGkqlJson } from "../../editor/gkql";
import type { EditorSession } from "../../editor/session";
import type { ProjectionFile } from "../../editor/service";
import { storeProjectionText } from "../../state/editor-effects";
import { dispatch } from "../../state/store";
import { Scalar, InvalidFields } from "./GkqlFields";

const useStyles = makeStyles({
  panel: { display: "grid", gap: "10px", padding: tokens.spacingHorizontalM },
  row: { display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "end" },
  port: { flex: "0 1 240px", minWidth: "140px" },
});

interface Binding { name: string; inputs: Record<string, string | { lit: unknown }> }

export function GkqlBindings({ session, projection, file, space, onEdit }: { session: EditorSession; projection: string; file: ProjectionFile; space?: string; onEdit: (file: string, text: string) => void }) {
  const s = useStyles();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(0);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<string>();
  const c = session.catalog;
  const ids = c.sources(projection, "producedBy");
  const parent = (id: string) => id.slice(0, id.lastIndexOf("/graph:"));
  const id = ids.find((x) => x === choice) ?? ids.find((x) => c.name(parent(x)) === space) ?? ids[0];
  if (!id) return <Text className={s.panel}>No graph uses this projection.</Text>;
  const owner = moduleOfId(id);
  const stored = session.texts[owner];
  const source = draft ?? session.localText(owner) ?? stored;
  let document, program;
  try {
    document = readGkqlJson(source) as { space: { graphs: Binding[] } };
    program = readGkql(session.texts[file.file]);
    if (!canEditGkqlStructure(source) || !Array.isArray(document?.space?.graphs)
      || document.space.graphs.some((g) => typeof g?.name !== "string" || (g.inputs != null && (typeof g.inputs !== "object" || Array.isArray(g.inputs))))) throw new Error();
  } catch {
    return <Text className={s.panel}>Check the module and projection text before editing the bindings.</Text>;
  }
  const binding = document.space.graphs.find((g) => g.name === c.name(id));
  if (!binding) return <Text className={s.panel}>Check the graph name in the space module.</Text>;
  const inputs = binding.inputs ?? {};
  const ports = new Set([...program.inputs, ...program.parameters].map((p) => p.name));
  const set = (name: string, value?: string | { lit: unknown }) => {
    const next = { ...inputs };
    if (value === undefined) delete next[name];
    else next[name] = value;
    const graphs = document.space.graphs.map((g) => g === binding ? { ...g, inputs: next } : g);
    const text = JSON.stringify({ ...document, space: { ...document.space, graphs } }, null, 2) + "\n";
    onEdit(owner, text);
    setDraft(text);
    setError("");
  };
  const save = async () => {
    setSaving(true);
    try {
      const failed = await storeProjectionText(owner, source, dispatch);
      if (failed) setError(failed);
      else setDraft(undefined);
    } finally { setSaving(false); }
  };
  return (
    <InvalidFields.Provider value={setInvalid}>
    <div className={s.panel}>
      <div className={s.row}>
        <Field className={s.port} label="Output graph" size="small">
          <Select value={id} disabled={saving} onChange={(_, d) => { setChoice(d.value); setDraft(undefined); setError(""); }}>
            {ids.map((x) => <option key={x} value={x}>{c.name(parent(x))} · {c.name(x)}</option>)}
          </Select>
        </Field>
        <Button appearance="primary" size="small" disabled={saving || source === stored || !!invalid} onClick={() => void save()}>Check &amp; store bindings</Button>
        <Text size={200}>Space module · {owner}</Text>
      </div>
      <Text size={200}>These bindings use the input names stored in the draft. Store changes to the program first.</Text>
      {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
      <div className={s.row}>
        {program.inputs.map((port, i) => {
          const current = inputs[port.name];
          const choices = c.children(parent(id), port.rows ? "source" : "graph").filter((x) => {
            if (x === id) return false;
            if (port.rows) {
              const type = c.targets(x, "provides")[0];
              return type && `${moduleOfId(type)}.${c.name(type)}` === port.rows;
            }
            const ontology = c.targets(c.targets(x, "producedBy")[0], "outputOntology")[0];
            return ontology === "d:" + port.ontology;
          }).map((x) => c.name(x));
          return <Field key={i} label={port.name} hint={port.ontology ?? port.rows} size="small" className={s.port}>
            <Select disabled={saving} value={typeof current === "string" ? current : ""} onChange={(_, d) => set(port.name, d.value || undefined)}>
              <option value="">Unconnected</option>
              {typeof current === "string" && !choices.includes(current) && <option value={current}>{current} (check type)</option>}
              {choices.map((name) => <option key={name}>{name}</option>)}
            </Select>
          </Field>;
        })}
        {program.parameters.map((param, i) => {
          const input = inputs[param.name];
          const override = typeof input === "object" && input !== null;
          return <div className={s.row} key={i}>
            <Scalar label={param.name} fixed={param.kind} value={override ? input.lit : param.default} disabled={saving}
              update={(lit) => set(param.name, { lit })} />
            {override && <Button size="small" disabled={saving} onClick={() => set(param.name)}>Reset {param.name}</Button>}
          </div>;
        })}
        {Object.keys(inputs).filter((name) => !ports.has(name)).map((name) => (
          <Button key={name} size="small" disabled={saving} onClick={() => set(name)}>Remove unused binding {name}</Button>
        ))}
      </div>
    </div>
    </InvalidFields.Provider>
  );
}
