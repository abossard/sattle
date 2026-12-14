import { Button, Checkbox, Field, Input, Select, Text, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import { ArrowDown16Regular, ArrowUp16Regular, Delete16Regular } from "@fluentui/react-icons";
import { createContext, useContext, useEffect, useId, useState, type Dispatch, type SetStateAction } from "react";
import { canEditGkqlStructure, readGkqlJson, type GkqlDrawing, type GkqlProgram } from "../../editor/gkql";
import { initialField, valueKinds, type Fields, type FieldSpec, type GkqlLanguage, type Signatures } from "../../editor/gkql-language";

const useStyles = makeStyles({
  stack: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
  row: { display: "flex", alignItems: "end", flexWrap: "wrap", gap: "6px", minWidth: 0 },
  grow: { flex: "1 1 96px", minWidth: 0, "& select": { minWidth: 0, maxWidth: "100%" } },
  block: { display: "flex", flexDirection: "column", gap: "8px", borderLeft: `2px solid ${tokens.colorNeutralStroke2}`, paddingLeft: "8px", minWidth: 0 },
  item: { padding: "8px", backgroundColor: tokens.colorNeutralBackground2, display: "flex", flexDirection: "column", gap: "8px", minWidth: 0, borderRadius: tokens.borderRadiusMedium },
  title: { display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap", "& > span": { overflowWrap: "anywhere" } },
  label: { flexGrow: 1, fontSize: tokens.fontSizeBase200, fontWeight: tokens.fontWeightSemibold },
  note: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase200, overflowWrap: "anywhere" },
  warning: { color: tokens.colorPaletteRedForeground1, fontSize: tokens.fontSizeBase200 },
});

export const InvalidFields = createContext<Dispatch<SetStateAction<number>> | null>(null);

function useInvalidText(value: string) {
  const report = useContext(InvalidFields);
  const [invalid, setInvalid] = useState<string | null>(null);
  useEffect(() => { setInvalid(null); }, [value]);
  useEffect(() => {
    if (invalid === null || !report) return;
    report((n) => n + 1);
    return () => report((n) => n - 1);
  }, [invalid, report]);
  return [invalid, setInvalid] as const;
}

type Data = Record<string, unknown>;
type Change = (next: unknown, burst?: string) => void;
export interface FieldContext {
  program: GkqlProgram;
  language: GkqlLanguage;
  disabled: boolean;
  options: Partial<Record<"graph" | "rows" | "column" | "ontology" | "entity" | "relationship" | "identity" | "rule" | "policy" | "property", string[]>>;
}

const object = (value: unknown): Data => value && typeof value === "object" && !Array.isArray(value) ? value as Data : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const string = (value: unknown) => typeof value === "string" ? value : "";
const replace = (items: unknown[], i: number, next: unknown) => items.map((v, j) => i === j ? next : v);
const without = (record: Data, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
const unique = (base: string, used: string[]) => {
  let i = 1;
  while (used.includes(base + i)) ++i;
  return base + i;
};

function Choices({ label, value, options, update, disabled }: { label: string; value: string; options: readonly string[]; update: (s: string) => void; disabled: boolean }) {
  const s = useStyles();
  return (
    <Field label={label} size="small" className={s.grow}>
      <Select value={value} disabled={disabled} onChange={(_, d) => update(d.value)}>
        {!options.includes(value) && <option value={value}>{value || "Choose…"}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </Select>
    </Field>
  );
}

function Entry({ label, value, disabled, update, options, hint, used }: {
  label: string; value: string; disabled: boolean; update: (v: string) => void; options?: readonly string[]; hint?: string; used?: string[];
}) {
  const id = useId();
  const [invalid, setInvalid] = useInvalidText(value);
  const s = useStyles();
  return (
    <>
      <Field label={label} hint={hint} size="small" className={s.grow}
        validationMessage={invalid !== null ? "Enter a unique name. Escape restores the previous name." : undefined}>
        <Input disabled={disabled} value={invalid ?? value} input={{ list: options?.length ? id : undefined }}
          onKeyDown={(e) => { if (e.key === "Escape" && invalid !== null) { e.stopPropagation(); setInvalid(null); } }}
          onChange={(_, d) => {
            if (used && (!d.value.trim() || (value !== d.value && used.includes(d.value)))) { setInvalid(d.value); return; }
            setInvalid(null);
            update(d.value);
          }} />
      </Field>
      {!!options?.length && <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </>
  );
}

function NumberField({ field, value, update, disabled }: { field: Extract<FieldSpec, { kind: "number" }>; value: unknown; update: Change; disabled: boolean }) {
  const s = useStyles();
  const exact = value == null ? "" : JSON.stringify(value);
  const [invalid, setInvalid] = useInvalidText(exact);
  return (
    <Field className={s.grow} label={field.label} size="small" hint={field.hint} validationMessage={invalid === null ? undefined : "Enter a valid number. Escape restores the previous value."}>
      <Input value={invalid ?? exact} inputMode="decimal" disabled={disabled} onKeyDown={(e) => { if (e.key === "Escape" && invalid !== null) { e.stopPropagation(); setInvalid(null); } }}
        onChange={(_, { value: v }) => {
          const ok = (field.integer ? /^-?(?:0|[1-9]\d*)$/ : /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i).test(v)
            && (field.min === undefined || Number(v) >= field.min) && (field.max === undefined || Number(v) <= field.max) && canEditGkqlStructure(v);
          setInvalid(ok ? null : v);
          if (ok) update(readGkqlJson(v), "value");
        }} />
    </Field>
  );
}

export function Scalar({ label, value, update, disabled, fixed }: { label: string; value: unknown; update: Change; disabled: boolean; fixed?: string }) {
  const s = useStyles();
  const type = fixed ?? (typeof value === "boolean" ? "Boolean" : typeof value === "string" || value == null ? "Text" : "Number");
  return (
    <div className={s.row}>
      {!fixed && <Choices label={`${label} type`} value={type} options={["Text", "Number", "Boolean"]} disabled={disabled}
        update={(t) => update(t === "Boolean" ? false : t === "Text" ? "" : 0)} />}
      {type === "Text" ? <Field size="small" label={label} className={s.grow}>
        <Textarea rows={Math.min(5, string(value).split("\n").length)} resize="vertical" disabled={disabled}
          value={typeof value === "string" || value === undefined ? string(value) : JSON.stringify(value)} onChange={(_, d) => update(d.value, "value")} />
      </Field>
        : type === "Boolean" ? <Choices label={label} value={String(value ?? false)} options={["true", "false"]} disabled={disabled} update={(x) => update(x === "true")} />
        : <NumberField field={{ kind: "number", label, integer: type === "Integer" }} value={value} disabled={disabled} update={update} />}
    </div>
  );
}

const expressionNames = { ref: "Column", lit: "Literal", param: "Parameter", fn: "Function", identity: "Identity" };
type ExprKind = keyof typeof expressionNames;

function Expression({ field, value, update, context }: {
  field: Extract<FieldSpec, { kind: "expression" }>; value: unknown; update: Change; context: FieldContext;
}) {
  const s = useStyles();
  const { mode, label } = field;
  const { disabled, language, program, options } = context;
  const expr = object(value);
  const aggregate = mode === "aggregate" || mode === "observe";
  const kinds: ExprKind[] = aggregate ? ["fn"] : mode === "identity" ? ["identity"] : mode === "literal" ? ["lit"]
    : mode === "create" ? ["lit", "ref"] : mode === "node" ? ["ref", "identity", "fn"] : mode === "nodeArgument" ? ["ref", "lit", "param", "fn", "identity"] : ["ref", "lit", "param", "fn"];
  const kind = (Object.keys(expressionNames) as ExprKind[]).find((key) => Object.hasOwn(expr, key)) ?? kinds[0];
  const fns: Signatures = mode === "observe" ? language.observations : aggregate ? language.aggregates : language.functions;
  const args = array(expr.args);
  const name = string(expr[kind]);
  const arity = kind === "fn" && Object.hasOwn(fns, name) ? fns[name] : undefined;
  const chooseFunction = (fn: string) => {
    const n = fns[fn];
    update({ fn, args: Array.from({ length: n === "many" ? Math.max(args.length, 2) : n }, (_, i) => args[i] ?? { ref: "" }) });
  };
  const choose = (type: string) => {
    const op = kinds.find((k) => expressionNames[k] === type)!;
    if (op === "fn") chooseFunction(Object.keys(fns)[0]);
    else if (op === "identity") update({ identity: "", args: [] });
    else update({ [op]: op === "param" ? program.parameters[0]?.name ?? "" : "" });
  };
  const argCount = Math.max(args.length, arity === "many" ? 2 : arity ?? 0);
  return (
    <div className={s.stack} role="group" aria-label={label}>
      <div className={s.row}>
        {kinds.length > 1 && <Choices label={`${label} expression`} options={kinds.map((k) => expressionNames[k])} value={expressionNames[kind]} disabled={disabled} update={choose} />}
        {kind === "ref" && <Entry label={mode === "node" ? "Identity reference" : `${label} column`} value={name} options={options.column} disabled={disabled} update={(ref) => update({ ...expr, ref }, "ref")} />}
        {kind === "param" && <Choices label={`${label} parameter`} value={name} options={program.parameters.map((p) => p.name)} disabled={disabled} update={(param) => update({ ...expr, param })} />}
        {kind === "fn" && <Choices label={`${label} function`} value={name} options={Object.keys(fns)} disabled={disabled} update={chooseFunction} />}
        {kind === "identity" && <Entry label={`${label} domain`} value={name} options={options.identity} disabled={disabled} update={(identity) => update({ ...expr, identity }, "identity")} />}
      </div>
      {kind === "lit" && <Scalar label={`${label} value`} value={expr.lit} disabled={disabled} update={(lit, burst) => update({ ...expr, lit }, burst)} />}
      {(kind === "identity" || kind === "fn") && (
        <div className={s.block}>
          {Array.from({ length: argCount }, (_, i) => (
            <div className={s.stack} key={i}>
              <Expression field={{ kind: "expression", label: `Argument ${i + 1}`, mode: kind === "fn" && (mode === "node" || mode === "nodeArgument") ? "nodeArgument" : undefined }} value={args[i]} context={context} update={(next, burst) => {
                const items = Array.from({ length: argCount }, (_, index) => args[index] ?? { ref: "" });
                update({ ...expr, args: replace(items, i, next) }, burst && `${i}.${burst}`);
              }} />
              {i >= (arity === "many" ? 2 : arity ?? 0) && <Button size="small" appearance="subtle" disabled={disabled}
                onClick={() => update({ ...expr, args: args.filter((_, j) => j !== i) })}>Remove argument {i + 1}</Button>}
            </div>
          ))}
          {(arity === undefined || arity === "many") && <Button size="small" disabled={disabled}
            onClick={() => update({ ...expr, args: [...args, { ref: "" }] })}>Add argument</Button>}
        </div>
      )}
    </div>
  );
}

function Collection({ field, value, context, update }: {
  field: Extract<FieldSpec, { kind: "map" | "list" }>; value: unknown; context: FieldContext; update: Change;
}) {
  const s = useStyles();
  const { label, item } = field;
  const { disabled } = context;
  const map = field.kind === "map";
  const entries: [string, unknown][] = map ? Object.entries(object(value)) : array(value).map((x, i) => [String(i), x]);
  const set = (pairs: [string, unknown][], burst?: string) => update(map ? Object.fromEntries(pairs) : pairs.map((p) => p[1]), burst);
  const move = (i: number, offset: number) => {
    const sorted = [...entries];
    sorted.splice(i + offset, 0, ...sorted.splice(i, 1));
    set(sorted);
  };
  return (
    <div className={s.stack} role="group" aria-label={label}>
      <div className={s.title}>
        <span className={s.label}>{label} ({entries.length})</span>
        <Button size="small" disabled={disabled} onClick={() => set([...entries, [unique(item.label.toLowerCase().replaceAll(" ", "_"), entries.map(([k]) => k)), initialField(item, context.language)]])}>
          Add {item.label.toLowerCase()}
        </Button>
      </div>
      {field.min && entries.length < field.min && <Text className={s.warning}>Add at least {field.min}.</Text>}
      {entries.map(([key, v], i) => (
        <div className={s.item} key={i}>
          <div className={s.row}>
            {map ? <Entry label={`${item.label} name`} value={key} used={entries.map(([k]) => k)} disabled={disabled} update={(name) => {
              if (entries.some(([other], index) => index !== i && name === other)) return;
              set(entries.map((pair, j) => j === i ? [name, v] : pair), `name${i}`);
            }} /> : <span className={s.label}>{item.label} {i + 1}</span>}
            {entries.length > 1 && <>
              <Button size="small" appearance="subtle" aria-label={`Move ${item.label} ${i + 1} up`} disabled={disabled || !i} icon={<ArrowUp16Regular />} onClick={() => move(i, -1)} />
              <Button size="small" appearance="subtle" aria-label={`Move ${item.label} ${i + 1} down`} disabled={disabled || i === entries.length - 1} icon={<ArrowDown16Regular />} onClick={() => move(i, 1)} />
            </>}
            <Button size="small" appearance="subtle" aria-label={`Remove ${item.label.toLowerCase()} ${map ? key : i + 1}`} disabled={disabled} icon={<Delete16Regular />} onClick={() => set(entries.filter((_, j) => j !== i))} />
          </div>
          <Control field={item} value={v} context={context} update={(next, burst) => set(entries.map((pair, j) => j === i ? [key, next] : pair), burst && `${i}.${burst}`)} />
        </div>
      ))}
    </div>
  );
}

function Table({ value, context: { disabled }, update }: { value: unknown; context: FieldContext; update: Change }) {
  const s = useStyles();
  const table = object(value), columns = object(table.columns), rows = array(table.rows).map(object);
  const change = (key: string, name?: string, burst?: string) => {
    if (name !== undefined && name !== key && Object.hasOwn(columns, name)) return;
    const rename = (row: Data) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== key || name !== undefined)
      .map(([k, v]) => [k === key ? name : k, v]));
    update({ ...table, key: table.key === key ? name : table.key, columns: rename(columns), rows: rows.map(rename) }, burst);
  };
  const add = unique("column", Object.keys(columns));
  const empty = (kind: unknown) => kind === "Boolean" ? false : kind === "Text" ? "" : 0;
  return (
    <div className={s.stack}>
      <div className={s.title}>
        <span className={s.label}>Column types</span>
        <Button size="small" disabled={disabled} onClick={() => update({ ...table, columns: { ...columns, [add]: "Text" }, rows: rows.map((row) => ({ ...row, [add]: "" })) })}>Add column</Button>
      </div>
      {Object.entries(columns).map(([name, kind], i) => <div className={s.row} key={i}>
        <Entry label="Column name" used={Object.keys(columns)} value={name} disabled={disabled} update={(v) => change(name, v, `column${i}`)} />
        <Choices label="Column type" options={valueKinds} value={string(kind)} disabled={disabled}
          update={(v) => update({ ...table, columns: { ...columns, [name]: v }, key: table.key === name && v !== "Text" ? undefined : table.key,
            rows: rows.map((row) => row[name] === empty(kind) || row[name] === undefined ? { ...row, [name]: empty(v) } : row) })} />
        <Button appearance="subtle" size="small" disabled={disabled} icon={<Delete16Regular />} aria-label={`Remove column ${name}`} onClick={() => change(name)} />
      </div>)}
      <Field label="Unique key" size="small">
        <Select disabled={disabled} value={string(table.key)} onChange={(_, d) => update({ ...table, key: d.value || undefined })}>
          <option value="">None</option>
          {Object.keys(columns).filter((key) => columns[key] === "Text").map((n) => <option key={n}>{n}</option>)}
        </Select>
      </Field>
      <div className={s.title}>
        <span className={s.label}>Rows ({rows.length})</span>
        <Button size="small" disabled={disabled || !Object.keys(columns).length} onClick={() => update({ ...table, rows: [...rows, Object.fromEntries(Object.entries(columns).map(([name, type]) => [name, empty(type)]))] })}>Add row</Button>
      </div>
      {rows.map((row, i) => <div className={s.item} key={i} role="group" aria-label={`Row ${i + 1}`}>
        <div className={s.title}>
          <span className={s.label}>Row {i + 1}</span>
          <Button size="small" disabled={disabled} icon={<Delete16Regular />} appearance="subtle" aria-label={`Remove row ${i + 1}`} onClick={() => update({ ...table, rows: rows.filter((_, j) => i !== j) })} />
        </div>
        {Object.entries(columns).map(([key, type]) => <Scalar key={key} label={key} fixed={string(type)} disabled={disabled} value={row[key]}
          update={(v, burst) => update({ ...table, rows: replace(rows, i, { ...row, [key]: v }) }, burst && `row${i}.${key}`)} />)}
      </div>)}
    </div>
  );
}

function Drawing({ field, value, context, update }: {
  field: Extract<FieldSpec, { kind: "drawing" }>; value: GkqlDrawing; context: FieldContext; update: Change;
}) {
  const s = useStyles();
  const { mode } = field;
  const { disabled, options } = context;
  const nodes = value.nodes ?? [], edges = value.edges ?? [];
  const names = [...nodes, ...edges].map((v) => v.var);
  const props = (output: boolean): Fields => ({
    props: { kind: "map", label: "Properties", item: { kind: "expression", label: "Property", ...(output ? {} : { mode: "literal", initial: { lit: "" } }) } },
  });
  return (
    <div className={s.stack}>
      <div className={s.title}>
        <span className={s.label}>{field.label}</span>
        <Button size="small" disabled={disabled || (mode === "nodes" && !!nodes.length) || (mode === "edges" && nodes.length >= 2)}
          onClick={() => update({ ...value, nodes: [...nodes, { var: unique("n", names), label: "" }] })}>Add node</Button>
      </div>
      {nodes.map((node, index) => {
        const set = (next: Data, burst?: string) => update({
          ...value, nodes: replace(nodes, index, next),
          ...(value.edges && next.var !== node.var ? { edges: edges.map((e) => ({
            ...e, from: e.from === node.var ? next.var : e.from, to: e.to === node.var ? next.var : e.to,
          })) } : {}),
        }, burst && `node${index}.${burst}`);
        return (
          <div className={s.item} key={index} role="group" aria-label={`Node ${index + 1}`}>
            <div className={s.row}>
              <Entry label="Node variable" used={names} disabled={disabled} value={node.var} update={(v) => set({ ...node, var: v }, "var")} />
              <Entry label="Node type" disabled={disabled} options={options.entity} value={node.label} update={(v) => set({ ...node, label: v }, "label")} />
              <Button size="small" appearance="subtle" icon={<Delete16Regular />} disabled={disabled} aria-label={`Remove node ${node.var}`} onClick={() => update({
                ...value, nodes: nodes.filter((_, i) => i !== index),
                ...(value.edges ? { edges: edges.filter((edge) => edge.from !== node.var && edge.to !== node.var) } : {}),
              })} />
            </div>
            {mode !== "match" && <Expression field={{ kind: "expression", label: "Identity", mode: "node" }} context={context} value={node.id}
              update={(id, burst) => set({ ...node, id }, burst && `id.${burst}`)} />}
            {mode === "nodes" && <Checkbox label="Extend an existing node" checked={node.extend === true} disabled={disabled} onChange={(_, d) => set({ ...node, extend: d.checked })} />}
            {mode !== "edges" && <GkqlFields fields={props(mode === "nodes")} value={node} context={context} change={set} />}
          </div>
        );
      })}
      {mode !== "nodes" && <Button size="small" disabled={disabled || nodes.length < 2 || (mode === "edges" && !!edges.length)}
        onClick={() => update({ ...value, edges: [...edges, { var: unique("r", names), label: "", from: nodes[0].var, to: nodes[1].var }] })}>Add relationship</Button>}
      {edges.map((edge, index) => {
        const set = (next: Data, burst?: string) => update({ ...value, edges: replace(edges, index, next) }, burst && `edge${index}.${burst}`);
        return (
          <div className={s.item} key={index} role="group" aria-label={`Relationship ${index + 1}`}>
            <div className={s.row}>
              <Entry label="Relationship variable" used={names} disabled={disabled} value={edge.var} update={(v) => set({ ...edge, var: v }, "var")} />
              <Entry label="Relationship type" options={options.relationship} disabled={disabled} value={edge.label} update={(v) => set({ ...edge, label: v }, "label")} />
              <Button size="small" disabled={disabled} appearance="subtle" icon={<Delete16Regular />} aria-label={`Remove relationship ${edge.var}`}
                onClick={() => update({ ...value, edges: edges.filter((_, i) => i !== index) })} />
            </div>
            <div className={s.row}>
              <Choices label="From" options={nodes.map((n) => n.var)} value={edge.from} disabled={disabled} update={(from) => set({ ...edge, from })} />
              <Choices label="To" options={nodes.map((n) => n.var)} value={edge.to} disabled={disabled} update={(to) => set({ ...edge, to })} />
            </div>
            {mode === "edges" && <>
              <Entry label="Relationship key" disabled={disabled} value={string(edge.key)} update={(key) => set({ ...edge, key: key || undefined }, "key")} />
              <Checkbox label="Extend an existing relationship" checked={edge.extend === true} disabled={disabled} onChange={(_, d) => set({ ...edge, extend: d.checked })} />
              <GkqlFields fields={props(true)} value={edge} context={context} change={set} />
            </>}
          </div>
        );
      })}
    </div>
  );
}

function Control({ field, context, value, update }: { field: FieldSpec; context: FieldContext; value: unknown; update: Change }) {
  const { label } = field;
  const { disabled, options, program } = context;
  switch (field.kind) {
    case "input": return <Choices label={label} options={program.inputs.filter((i) => i[field.accepts]).map((i) => i.name)} value={string(value)} disabled={disabled} update={update} />;
    case "text": return <Entry label={label} disabled={disabled} value={string(value)} hint={field.hint} options={field.suggest && options[field.suggest]}
      update={(text) => update(text, "text")} />;
    case "select": return <Choices label={label} options={field.options} value={string(value)} disabled={disabled} update={update} />;
    case "boolean": return <Checkbox checked={value === true} label={label} disabled={disabled} onChange={(_, d) => update(d.checked)} />;
    case "number": return <NumberField field={field} value={value} disabled={disabled} update={update} />;
    case "literal": return <Scalar label={label} value={value} disabled={disabled} update={update} />;
    case "expression": return <Expression field={field} value={value} update={update} context={context} />;
    case "table": return <Table value={value} context={context} update={update} />;
    case "drawing": return <Drawing field={field} value={object(value) as GkqlDrawing} context={context} update={update} />;
    case "list": case "map": return <Collection field={field} value={value} context={context} update={update} />;
    case "record": return <GkqlFields fields={field.fields} context={context} value={object(value)} change={update} />;
  }
}

export function GkqlFields({ fields, value, change, context }: { fields: Fields; value: Data; change: (v: Data, burst?: string) => void; context: FieldContext }) {
  const s = useStyles();
  return (
    <div className={s.stack}>
      {Object.entries(fields).map(([name, field]) => {
        const set = (v: unknown, burst?: string) => {
          const result = field.excludes ? without(value, field.excludes) : value;
          change({ ...result, [name]: v }, burst && `${name}.${burst}`);
        };
        if (field.optional && value[name] == null) return (
          <Button key={name} size="small" appearance="subtle" disabled={context.disabled} onClick={() => set(initialField(field, context.language))}>
            {field.excludes && value[field.excludes] != null ? "Use" : "Add"} {field.label.toLowerCase()}
          </Button>
        );
        return (
          <div key={name} className={s.stack}>
            {field.optional && <div className={s.title}>
              <span className={s.label}>{field.label}</span>
              <Button size="small" disabled={context.disabled} appearance="subtle" icon={<Delete16Regular />} aria-label={`Remove ${field.label.toLowerCase()}`}
                onClick={() => change(without(value, name))} />
            </div>}
            <Control field={field} value={value[name]} context={context} update={set} />
          </div>
        );
      })}
    </div>
  );
}
