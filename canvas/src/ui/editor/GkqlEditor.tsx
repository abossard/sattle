import { Badge, Button, Field, Input, Menu, MenuGroup, MenuGroupHeader, MenuItem, MenuList, MenuPopover, MenuTrigger, MessageBar, MessageBarBody, Select, Tab, TabList, Text, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import { Add20Regular, ArrowRedo20Regular, ArrowUndo20Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent } from "react";
import {
  appendVerb, canEditGkqlStructure, checkGkql, connect, focusOf, foldPolicy, hasComments, layoutGkql, portsFor, readGkqlJson, renameVerb, rewire, rowsByVerb, sourcesFor, spanOf, verbAt, verbFocus, verbStyle, wirePort,
  type GkqlProgram, type GkqlVerb, type GkqlWire,
} from "../../editor/gkql";
import { checkStep, openCheck, openModel, step } from "../../editor/gkql-editing";
import type { Preview } from "../../editor/service";
import { gkqlLanguage, type GkqlNodePlugin } from "../../editor/gkql-language";
import { debugGraphs } from "../../editor/gkql-debug";
import { GkqlDebugger } from "./GkqlDebugger";
import { GkqlFields, InvalidFields, type FieldContext } from "./GkqlFields";
import { GkqlGraph } from "./GkqlGraph";
import { GkqlOutline } from "./GkqlOutline";
import type { EditorProps } from "./languages";

const useStyles = makeStyles({
  root: { display: "grid", gridTemplateRows: "auto auto minmax(0, 1fr)", height: "100%", minHeight: 0 },
  toolbar: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", padding: "4px 12px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  name: { color: tokens.colorNeutralForeground2, overflowWrap: "anywhere", marginRight: "8px" },
  grow: { flexGrow: 1 },
  messages: { display: "flex", flexDirection: "column", gap: "4px", "&:not(:empty)": { padding: "4px 12px" } },
  workspace: {
    display: "grid", gridTemplateColumns: "minmax(160px, 200px) minmax(0, 1fr) minmax(332px, 36%)", minHeight: 0,
    "@media (max-width: 840px)": { gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "minmax(160px, 1fr) minmax(96px, auto) minmax(160px, 1fr)", overflow: "auto" },
  },
  sidebar: { display: "flex", flexDirection: "column", gap: "8px", overflow: "auto", minHeight: 0, padding: "8px 12px", borderLeft: `1px solid ${tokens.colorNeutralStroke2}` },
  problems: { display: "flex", flexDirection: "column", gap: "4px", paddingBottom: "8px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  problemList: { listStyle: "none", margin: 0, padding: 0 },
  problem: { justifyContent: "start", textAlign: "start", color: tokens.colorPaletteRedForeground1, minWidth: 0, fontWeight: tokens.fontWeightRegular },
  row: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" },
  wireRow: { display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", alignItems: "center", gap: "6px" },
  tabs: { position: "sticky", top: "-8px", zIndex: 1, backgroundColor: tokens.colorNeutralBackground1, borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, "& [role=tab]": { paddingLeft: "6px", paddingRight: "6px" } },
  status: { fontSize: tokens.fontSizeBase200, color: tokens.colorNeutralForeground2 },
  title: { fontFamily: tokens.fontFamilyMonospace, overflowWrap: "anywhere", flexGrow: 1 },
  code: { display: "flex", flexDirection: "column", minHeight: "240px", flexGrow: 1 },
  text: { flexGrow: 1, display: "flex" },
  mono: { fontFamily: tokens.fontFamilyMonospace, whiteSpace: "pre", fontSize: tokens.fontSizeBase200, overflowWrap: "normal", overflowX: "auto", maxHeight: "none", flexGrow: 1 },
  divider: { border: "none", borderTop: `1px solid ${tokens.colorNeutralStroke2}`, width: "100%", margin: 0 },
});

function Settings({ node, disabled, update }: { node: GkqlVerb; disabled: boolean; update: (next: GkqlVerb) => void }) {
  const s = useStyles();
  const { id, verb, ...fields } = node;
  const initial = JSON.stringify(fields, null, 2);
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  return (
    <details>
      <summary>Operation JSON</summary>
      <Textarea size="small" aria-label="Operation JSON" rows={8} value={text} onChange={(_, d) => setText(d.value)} readOnly={disabled} textarea={{ className: s.mono }} />
      <Button size="small" disabled={disabled || text === initial} onClick={() => {
        try {
          if (!canEditGkqlStructure(text)) throw new Error("Use the GKQL tab to keep comments or exact numbers.");
          const settings = readGkqlJson(text);
          if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new Error("Expected an object.");
          update({ ...settings, id, verb });
          setError("");
        } catch (e) { setError((e as Error).message); }
      }}>Apply operation</Button>
      {error && <Text role="alert">{error}</Text>}
    </details>
  );
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i;

/** A literal of the policy as typed: text stays text, a number or a boolean must still be one. Undefined when it is not. */
function readPolicyValue(was: unknown, text: string): unknown {
  if (typeof was === "string") return text;
  if (typeof was === "boolean") return text === "true" ? true : text === "false" ? false : undefined;
  return NUMBER.test(text) && canEditGkqlStructure(text) ? readGkqlJson(text) : undefined;
}

/** A fold's policy is the rows on its policy input: the literal columns of that step are edited here, in place. */
function FoldPolicy({ policy, program, node, readOnly, change }: { policy: NonNullable<GkqlNodePlugin["policy"]>; program: GkqlProgram; node: GkqlVerb; readOnly: boolean; change: (program: GkqlProgram) => void }) {
  const s = useStyles();
  const { source, columns } = foldPolicy(program, node, policy);
  const literals = columns.flatMap(({ name, lit }) => lit ? [{ name, was: lit.value }] : []);
  const initial = Object.fromEntries(literals.map(({ name, was }) => [name, typeof was === "string" ? was : JSON.stringify(was)]));
  const [values, setValues] = useState(initial);
  if (!source || columns.length === 0) return null;
  const read = Object.fromEntries(literals.map(({ name, was }) => [name, readPolicyValue(was, values[name])]));
  const valid = literals.every(({ name }) => read[name] !== undefined);
  return (
    <>
      <hr className={s.divider} />
      <Text weight="semibold">Policy from {source.id}</Text>
      <div className={s.row}>{columns.map(({ name, lit }) => lit
        ? <Field label={name} size="small" key={name} validationMessage={read[name] === undefined ? `Expected ${typeof lit.value === "boolean" ? "true or false" : "a number"}.` : undefined}>
          <Input disabled={readOnly} inputMode={typeof lit.value === "string" || typeof lit.value === "boolean" ? "text" : "decimal"} value={values[name]} onChange={(_, d) => setValues({ ...values, [name]: d.value })} />
        </Field>
        : <Text key={name} size={200}>{name}: computed by {source.id}</Text>)}</div>
      {literals.length > 0 && <Button size="small" disabled={readOnly || !valid || JSON.stringify(values) === JSON.stringify(initial)} onClick={() => change({
        ...program, verbs: program.verbs.map((verb) => verb.id !== source.id ? verb : {
          ...source, [policy.values]: { ...source[policy.values] as object, ...Object.fromEntries(literals.map(({ name }) => [name, { ...(source[policy.values] as Record<string, object>)[name], lit: read[name] }])) },
        }),
      })}>Apply policy</Button>}
    </>
  );
}

function Operation({ context, node, change, remove }: {
  context: FieldContext; node: GkqlVerb; change: (program: GkqlProgram, burst?: string, select?: string) => void; remove: () => void;
}) {
  const s = useStyles();
  const { program, language, disabled: readOnly } = context;
  const plugin = language.nodes.get(node.verb);
  const [name, setName] = useState(node.id);
  const rename = renameVerb(program, node.id, name);
  const update = (next: GkqlVerb, burst?: string) => change({ ...program, verbs: program.verbs.map((verb) => verb === node ? next : verb) }, burst && `${node.id}/${burst}`);
  const available = sourcesFor(program, node.id, language);
  const incoming = program.wires.filter((wire) => wire.to === node.id);
  const connect = (port: string, previous?: GkqlWire, index = 0) => (
    <Field key={`${port}/${index}`} label={port === "in" ? "Input operation" : `${port === "left" ? "Left" : port === "right" ? "Right" : port} input`} size="small" orientation="horizontal" className={s.wireRow}>
      <Select disabled={readOnly} value={previous?.from ?? ""} onChange={(_, d) => change(rewire(program, node.id, port, d.value, previous, language))}>
        <option value="">Unconnected</option>
        {previous && !available.some((verb) => verb.id === previous.from) && <option value={previous.from}>{previous.from}</option>}
        {available.map((verb, i) => <option key={i} value={verb.id}>{verb.id} · {verb.verb}</option>)}
      </Select>
    </Field>
  );
  const ports = [...new Set([...portsFor(node.verb, language), ...incoming.map(wirePort)])];
  return (
    <>
      <div className={s.row}>
        <Text as="h2" weight="semibold" size={400} className={s.title}>{node.id}</Text>
        <Badge size="small" appearance="outline" color="informative">{node.verb}</Badge>
      </div>
      <Text className={s.status}>{plugin?.description ?? "No editor plugin for this operation. Use Operation JSON."}</Text>
      <details>
        <summary>Operation name</summary>
        <div className={s.row}>
          <Input size="small" aria-label="Operation name" disabled={readOnly} value={name} onChange={(_, d) => setName(d.value)} />
          <Button size="small" disabled={readOnly || rename === program} onClick={() => change(rename, undefined, verbFocus(name))}>Rename</Button>
          {name !== node.id && rename === program && <Text role="alert">Enter a unique name.</Text>}
        </div>
      </details>
      {ports.flatMap((port) => {
        const onPort = incoming.filter((wire) => wirePort(wire) === port);
        const items = onPort.map((wire, index) => connect(port, wire, index));
        if (!items.length || plugin?.ports.find((p) => p.name === port)?.many) items.push(connect(port, undefined, items.length));
        return items;
      })}
      {plugin?.policy && <FoldPolicy key={JSON.stringify(foldPolicy(program, node, plugin.policy))} policy={plugin.policy} program={program} node={node} readOnly={readOnly} change={change} />}
      {plugin && <GkqlFields fields={plugin.fields} value={node} context={context} change={(next, burst) => update(next as GkqlVerb, burst)} />}
      <Settings key={JSON.stringify(node)} node={node} disabled={readOnly} update={update} />
      <Button appearance="subtle" size="small" disabled={readOnly} onClick={remove}>Remove operation</Button>
    </>
  );
}

/** The first offset where two texts differ. */
const firstDifference = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };

const ADD_GROUPS = [["input", "Read"], ["transform", "Transform"], ["aggregate", "Combine"], ["output", "Write"]] as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] };

/** A selected wire: where it runs, and its removal. */
function WirePanel({ focus, readOnly, remove }: { focus: string; readOnly: boolean; remove: () => void }) {
  const [, from, to, port] = /^wire:(.+)>(.+)\.([^.]+)$/.exec(focus) ?? [];
  return (
    <>
      <Text as="h2" weight="semibold" size={400}>Wire</Text>
      <Text>{from} feeds {port === "in" ? to : `the ${port} input of ${to}`}.</Text>
      <Button appearance="subtle" size="small" disabled={readOnly} onClick={remove}>Remove wire</Button>
    </>
  );
}

/**
 * The editor of a GKQL projection: the outline (steps), the graph and a side panel with the selected element and the program text, all
 * showing one model (`gkql-editing.ts`). Problems from the editor's own check and from the engine's last check sit on the element they name.
 */
export default function GkqlEditor({ file, source, initialTab = "wires", starter, recoveredText, pendingFile, diagnostics, store, onEdit, rows, trace, version, cuts, catalog, schemas, language = gkqlLanguage }: EditorProps) {
  const s = useStyles();
  const projectionId = `d:${file.projection.slice(0, file.projection.lastIndexOf("."))}/projection:${file.projection.split(".").at(-1)}`;
  const ours = useMemo(() => (diagnostics ?? []).filter((d) => d.file === file.file || d.focus === projectionId || d.focus.startsWith(projectionId + "/")), [diagnostics, file.file, projectionId]);
  const [model, dispatch] = useReducer(step, recoveredText ?? source ?? "", (text) => openModel(text, language));
  const [side, setSide] = useState<string>(initialTab === "source" ? "source" : "operation");
  // the engine checked the draft's text when it opened the draft: the editor opens on that check
  const [status, check] = useReducer(checkStep, model.text === source && diagnostics !== undefined && !ours.some((d) => d.severity === "error"), openCheck);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const fromText = useRef(false);
  const loading = useRef(false);
  const noted = useRef(model.text);
  const seen = useRef(source);
  const root = useRef<HTMLDivElement>(null);
  const caretAt = useRef<number | null>(null);
  const [counted, setCounted] = useState<{ text: string; version?: number; preview?: Preview; operators?: { op: string; rows: string }[] }>();
  const [breakpoints, setBreakpoints] = useState(new Set<string>());
  const [instance, setInstance] = useState("");
  const [sample, setSample] = useState("20");
  const [cut, setCut] = useState("");
  const [sampleId] = useState(() => "cuts-" + projectionId);
  const [invalid, setInvalid] = useState(0);
  const [busy, setBusy] = useState(false);
  const [traceError, setTraceError] = useState("");
  const request = useRef(0);
  const sidebar = useRef<HTMLElement>(null);
  // a removal unmounts the control that had focus: focus moves to the graph
  const removeAndFocus = (focus: string) => { dispatch({ t: "remove", focus }); root.current?.querySelector<HTMLElement>("[aria-label='GKQL operations and wires']")?.focus(); };
  const { text, program } = model;
  const changed = text !== (source ?? "");
  const canPreview = !changed && !pendingFile && !invalid && !model.error;
  const checking = status.phase === "checking";
  const readOnly = !store || checking;
  const structureEditable = canEditGkqlStructure(text);
  const frozen = readOnly || !structureEditable || model.error !== null;
  const result = counted?.text === text && counted.version === version && canPreview ? counted : undefined;
  const graphs = result?.preview ? debugGraphs(result.preview, projectionId, catalog) : [];
  const operators = result?.operators ?? (graphs.find((g) => g.id === instance) ?? graphs[0])?.operators;
  const stopped = useMemo(() => {
    const names = new Set<string>();
    if (program) for (const op of breakpoints) {
      const focus = focusOf(program, projectionId, op);
      if (focus) names.add(focus);
    }
    return names;
  }, [program, projectionId, breakpoints]);
  const counts = program && operators ? rowsByVerb(program, projectionId, operators, language) : undefined;
  useEffect(() => {
    request.current++;
    setCounted(undefined);
    setTraceError("");
    setBusy(false);
    return () => { request.current++; };
  }, [text, version, file.file, source, cut, sample, pendingFile, canPreview]);
  useEffect(() => { if (sidebar.current) sidebar.current.scrollTop = 0; }, [side, model.selected]);
  useEffect(() => {
    if (model.selected) setSide((tab) => tab === "program" ? "operation" : tab);
  }, [model.selected]);

  // a source that arrives while nothing was edited becomes the text; every other change of the text is the author's
  useEffect(() => {
    const before = seen.current;
    seen.current = source;
    if (source !== undefined && source !== before && model.text === (before ?? "")) { loading.current = true; dispatch({ t: "load", text: source }); }
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (model.text === noted.current) return;
    noted.current = model.text;
    if (loading.current) loading.current = false;
    else { onEdit?.(model.text); check({ t: "edit" }); }
  }, [model.text, onEdit]);

  const problems = useMemo(() => {
    if (!program) return [];
    const engine = changed ? [] : ours;
    return [...checkGkql(program, language), ...engine.map((d) => ({ focus: focusOf(program, projectionId, d.focus), message: d.message }))];
  }, [program, changed, ours, projectionId, language]);
  const byFocus = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of problems) if (p.focus) map.set(p.focus, [...(map.get(p.focus) ?? []), p.message]);
    return map;
  }, [problems]);

  // undo and redo in the text keep the caret where the text changed
  useEffect(() => {
    if (caretAt.current === null || !textArea.current) return;
    textArea.current.focus({ preventScroll: true });
    textArea.current.setSelectionRange(caretAt.current, caretAt.current);
    caretAt.current = null;
  }, [model.text]);
  // the verb selected elsewhere shows in the text: the caret moves to its object, scrolled into view
  useEffect(() => {
    if (fromText.current) { fromText.current = false; return; }
    const area = textArea.current;
    if (side !== "source" || !area || !model.selected?.startsWith("verb:")) return;
    const span = spanOf(text, model.selected.slice(5));
    if (!span) return;
    area.setSelectionRange(span[0], span[0]);
    area.scrollTop = Math.max(0, (text.slice(0, span[0]).split("\n").length - 2) * (parseFloat(getComputedStyle(area).lineHeight) || 16));
  }, [model.selected, side]); // eslint-disable-line react-hooks/exhaustive-deps

  async function checkAndStore() {
    if (!store || invalid) return;
    check({ t: "start" });
    try { check({ t: "answer", error: (await store(text)) || null }); }
    catch (error) { check({ t: "answer", error: (error as Error).message }); }
  }
  async function showRows() {
    if (!program || !canPreview || busy || checking) return;
    const token = ++request.current;
    setCounted(undefined);
    setBusy(true);
    setTraceError("");
    try {
      const reply = trace ? { preview: await trace(sample, cut || undefined) } : { operators: await rows!() };
      if (token === request.current) setCounted({ text, version, ...reply });
    } catch (error) {
      if (token === request.current) setTraceError((error as Error).message);
    } finally {
      if (token === request.current) setBusy(false);
    }
  }
  const selectSide = (tab: string) => {
    setSide(tab);
    if (tab === "debug" && !result) void showRows();
  };
  const add = (verb: string) => {
    if (!program) return;
    setSide("operation");
    let next = appendVerb(program, verb, language);
    const made = next.verbs.at(-1)!.id;
    const feeding = model.selected?.startsWith("verb:") ? model.selected.slice(5) : null;
    const wired = feeding ? connect(next, feeding, made, language) : null;
    if (wired && typeof wired !== "string") next = wired;
    dispatch({ t: "change", program: next, select: verbFocus(made) });
  };
  const caret = () => {
    const area = textArea.current;
    if (!program || !area) return;
    const id = verbAt(text, program, area.selectionStart);
    if (id && verbFocus(id) !== model.selected) { fromText.current = true; dispatch({ t: "select", focus: verbFocus(id) }); }
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (invalid && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); e.stopPropagation(); return; }
    const target = e.target as HTMLElement;
    const field = target.closest("input, textarea, select, [contenteditable], [role=menu]");
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && (k === "z" || k === "y") && (!field || target === textArea.current)) {
      e.preventDefault();
      if (readOnly) return;
      const redo = k === "y" || e.shiftKey;
      const next = redo ? model.future[0] : model.past.at(-1);
      if (next !== undefined && target === textArea.current) caretAt.current = firstDifference(text, next);
      dispatch({ t: redo ? "redo" : "undo" });
      return;
    }
    // Delete and Alt+arrows act on the focused card, wire or step (or the selection when the graph itself has focus), never from other controls
    const view = target.closest("[aria-label='GKQL operations and wires'], [role=listbox]");
    if (field || mod || !view) return;
    const owner = target.closest<HTMLElement>("[data-verb], [data-step], [data-wire]");
    const focused = owner ? owner.dataset.wire ?? verbFocus(owner.dataset.verb ?? owner.dataset.step!) : model.selected;
    if (e.key === "Escape" && model.gesture.t === "connecting") { e.preventDefault(); dispatch({ t: "connect-cancel" }); }
    else if ((e.key === "Delete" || e.key === "Backspace") && focused && !frozen) {
      e.preventDefault();
      dispatch({ t: "remove", focus: focused });
      // the removed element had focus: keep it in the view it was removed from
      (view as HTMLElement).focus();
    }
    else if (e.altKey && ARROWS[e.key] && program && focused?.startsWith("verb:")) {
      const card = layoutGkql(program, model.moved, language).cards.find((c) => verbFocus(c.verb.id) === focused);
      if (!card) return;
      e.preventDefault();
      dispatch({ t: "move", id: card.verb.id, to: { x: card.x + ARROWS[e.key][0], y: card.y + ARROWS[e.key][1] } });
    }
  };

  const selectedVerb = model.selected?.startsWith("verb:") ? program?.verbs.find((v) => verbFocus(v.id) === model.selected) : undefined;
  const context = useMemo<FieldContext | null>(() => {
    if (!program) return null;
    const modules = catalog?.modules().filter((m) => m.name !== "sattle.kernel") ?? [];
    const graphField = selectedVerb && Object.entries(language.nodes.get(selectedVerb.verb)?.fields ?? {})
      .find(([, f]) => f.kind === "input" && f.accepts === "ontology")?.[0];
    const input = program.inputs.find((p) => graphField && p.name === selectedVerb?.[graphField]);
    const relevant = new Set([input?.ontology ?? program.ontology]);
    for (const name of relevant) for (const imp of modules.find((m) => m.name === name)?.imports ?? []) relevant.add(imp);
    const names = (slot: string) => [...new Set([...relevant].flatMap((m) => catalog?.children("d:" + m, slot).map((id) => catalog.name(id)) ?? []))].sort();
    const inputs = program.wires.filter((w) => w.to === selectedVerb?.id).map((w) => verbFocus(w.from));
    const column = new Set<string>();
    for (const entry of schemas?.[projectionId] ?? []) {
      if (inputs.includes(focusOf(program, projectionId, entry.op) ?? "")) for (const c of entry.columns) column.add(c.name);
    }
    return { program, language, disabled: frozen, options: {
      entity: names("entity"), relationship: names("rel"), identity: names("identity"), policy: names("equivalence"), property: names("prop"),
      ontology: modules.map((m) => m.name), rows: modules.flatMap((m) => catalog!.children(m.id, "rows").map((id) => `${m.name}.${catalog!.name(id)}`)),
      column: [...column], rule: Array.isArray(program.rules) ? program.rules.flatMap((r) => typeof r?.name === "string" ? [r.name] : []) : [],
    } };
  }, [program, language, selectedVerb, projectionId, frozen, schemas, catalog]);
  const error = status.phase === "error" ? status.message : null;
  const sourceView = (
    <div className={s.code}>
      <Textarea resize="none" aria-label="GKQL source" value={text} readOnly={readOnly} className={s.text}
        textarea={{ ref: textArea, className: s.mono, spellCheck: false }} onChange={(event, d) => {
          if (!program) {
            setSide("source");
            caretAt.current = event.target.selectionStart;
          }
          dispatch({ t: "type", text: d.value });
        }} onSelect={caret} />
    </div>
  );
  return (
    <InvalidFields.Provider value={setInvalid}>
    <div ref={root} className={s.root} onKeyDown={key}>
      <div className={s.toolbar}>
        <Text font="monospace" size={200} className={s.name}>{program?.graph ?? file.projection}</Text>
        <Button size="small" appearance="subtle" icon={<ArrowUndo20Regular />} disabled={readOnly || !model.past.length} onClick={() => dispatch({ t: "undo" })} aria-label="Undo edit" title="Undo the last edit of this projection (Ctrl+Z)" />
        <Button size="small" appearance="subtle" icon={<ArrowRedo20Regular />} disabled={readOnly || !model.future.length} onClick={() => dispatch({ t: "redo" })} aria-label="Redo edit" title="Redo (Ctrl+Shift+Z)" />
        {program && <Menu>
          <MenuTrigger disableButtonEnhancement><Button size="small" icon={<Add20Regular />} disabled={frozen}>Add operation</Button></MenuTrigger>
          <MenuPopover><MenuList>
            {ADD_GROUPS.map(([style, label]) => <MenuGroup key={style}><MenuGroupHeader>{label}</MenuGroupHeader>
              {[...language.nodes.keys()].filter((v) => verbStyle(v, language) === style).map((v) => <MenuItem key={v} onClick={() => add(v)}>{v}</MenuItem>)}
            </MenuGroup>)}
          </MenuList></MenuPopover>
        </Menu>}
        {starter && !readOnly && !changed && program?.verbs.length === 0 && <Button size="small" onClick={() => { dispatch({ t: "replace", text: starter }); setSide("source"); }}>Load starter GKQL</Button>}
        <span className={s.grow} />
        {changed && <Text size={200}>Local changes</Text>}
        {status.phase === "checked" && program && !model.error && !invalid && !problems.length && <Badge color="success" appearance="tint">Projection checked</Badge>}
        {(rows || trace) && <Button size="small" disabled={!program || !canPreview || checking || busy} title="Preview the stored draft and show the rows after each operation" onClick={() => void showRows()}>Show rows</Button>}
        {store && <Button size="small" appearance="primary" disabled={!program || !changed || checking || model.error !== null || !!invalid} onClick={() => void checkAndStore()}>{checking ? "Checking…" : "Check & store"}</Button>}
      </div>
      <div aria-live="polite" className={s.messages}>
        {!!invalid && <MessageBar intent="error"><MessageBarBody>Correct the highlighted fields before storing or debugging. Escape restores the previous value.</MessageBarBody></MessageBar>}
        {traceError && <MessageBar intent="error"><MessageBarBody>{traceError}</MessageBarBody></MessageBar>}
        {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
        {model.error && text.trim() && <MessageBar intent="error"><MessageBarBody>
          The text is not a GKQL program. {program && "The graph shows the last valid program."}
          <details><summary>Error details</summary>{model.error}</details>
        </MessageBarBody></MessageBar>}
        {model.notice && <MessageBar intent="warning"><MessageBarBody>{model.notice}</MessageBarBody></MessageBar>}
        {model.gesture.t === "connecting" && <MessageBar intent="info"><MessageBarBody>Connecting from {model.gesture.from}: choose the operation it feeds. Escape cancels.</MessageBarBody></MessageBar>}
        {!structureEditable && <MessageBar intent="info"><MessageBarBody>{hasComments(text) ? "Use the GKQL tab to keep comments." : "Use the GKQL tab to keep exact numbers in this browser."}</MessageBarBody></MessageBar>}
      </div>
      {!program ? sourceView : (
        <div className={s.workspace}>
          <GkqlOutline model={model} breakpoints={stopped} problems={byFocus} dispatch={dispatch} />
          <GkqlGraph model={model} breakpoints={stopped} problems={byFocus} rows={counts} readOnly={frozen} dispatch={dispatch} />
          <section ref={sidebar} className={s.sidebar} aria-label="Selection and text">
            <TabList size="small" className={s.tabs} aria-label="GKQL views" selectedValue={side} onTabSelect={(_, { value }) => selectSide(String(value))}>
              <Tab value="operation">Operation</Tab>
              <Tab value="program">Program</Tab>
              <Tab value="source">GKQL</Tab>
              {trace && <Tab value="debug" disabled={!!invalid}>Debug</Tab>}
            </TabList>
            {problems.length > 0 && (
              <div className={s.problems}>
                <Text as="h2" weight="semibold" size={300}>Problems ({problems.length})</Text>
                <ul className={s.problemList}>
                  {problems.map((p, i) => <li key={i}>
                    <Button size="small" appearance="transparent" className={s.problem} disabled={!p.focus} onClick={() => { dispatch({ t: "select", focus: p.focus }); setSide(p.focus?.startsWith("port:") ? "program" : "operation"); }}>
                      {p.focus?.startsWith("verb:") ? `${p.focus.slice(5)}: ` : ""}{p.message}
                    </Button>
                  </li>)}
                </ul>
              </div>
            )}
            {side === "debug" && trace && <>
              <div className={s.row}>
                <Field size="small" label="Sample rows"><Select disabled={busy} value={sample} onChange={(_, d) => setSample(d.value)}>
                  {["1", "5", "20", "100", "1000"].map((n) => <option key={n}>{n}</option>)}
                </Select></Field>
                {!!cuts?.length && <Field size="small" label="Evidence cut"><Input style={{ width: 100 }} size="small" disabled={busy}
                  placeholder="Latest" input={{ list: sampleId }} value={cut} onChange={(_, d) => setCut(d.value)} /></Field>}
                {cuts && <datalist id={sampleId}>{cuts.slice(-200).reverse().map((n) => <option key={n} value={n} />)}</datalist>}
                <Button disabled={busy || !canPreview || checking || (!!cut && !cuts?.includes(cut))} size="small" onClick={() => void showRows()}>{busy ? "Replaying…" : "Run preview"}</Button>
              </div>
              {cut && !cuts?.includes(cut) && <Text role="alert">Select an available cut or clear the field for the latest data.</Text>}
              {changed && <Text>Check and store your changes before debugging.</Text>}
              {!changed && pendingFile && <Text>Store the changes to {pendingFile} before debugging.</Text>}
              {canPreview && !result && !busy && <Text>Run a preview to inspect the stored draft.</Text>}
            </>}
            {result?.preview && <div hidden={side !== "debug"}>
              <GkqlDebugger program={program} projectionId={projectionId} preview={result.preview} graph={instance} onGraph={setInstance}
                focus={model.selected} select={(focus) => { if (side === "debug") dispatch({ t: "select", focus }); }}
                catalog={catalog} schemas={schemas} language={language} breakpoints={breakpoints} toggle={(op) => {
                  setBreakpoints((prior) => {
                    const next = new Set(prior);
                    if (next.has(op)) next.delete(op); else next.add(op);
                    return next;
                  });
                }} />
            </div>}
            {side === "debug" ? null : side === "source" ? sourceView : side === "program" ? (
              <>
                <Text weight="semibold" size={400}>{program.graph}</Text>
                <Text className={s.status}>Store the program, then select Bindings to connect the inputs.</Text>
                <GkqlFields fields={language.program} value={program} context={context!} change={(next, burst) => dispatch({ t: "change", program: next as GkqlProgram, burst: burst && "program/" + burst })} />
              </>
            ) : selectedVerb ? (
              <Operation key={selectedVerb.id} context={context!} node={selectedVerb} change={(next, burst, select) => dispatch({ t: "change", program: next, burst, select })} remove={() => removeAndFocus(verbFocus(selectedVerb.id))} />
            ) : model.selected?.startsWith("wire:") ? (
              <WirePanel focus={model.selected} readOnly={frozen} remove={() => removeAndFocus(model.selected!)} />
            ) : (
              <>
                <Text as="h2" weight="semibold" size={400}>Inputs</Text>
                {program.inputs.length ? <div className={s.row}>{program.inputs.map((input) => <Badge key={input.name} color="informative" appearance="outline">{input.name}{input.rows ? ` · rows ${input.rows}` : input.ontology ? ` · ${input.ontology}` : ""}</Badge>)}</div> : <Text>No inputs.</Text>}
                <Text size={200}>Select a step or a card to edit it.</Text>
              </>
            )}
          </section>
        </div>
      )}
    </div>
    </InvalidFields.Provider>
  );
}
