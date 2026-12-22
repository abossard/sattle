// Inspector of the selected element: change in this revision, properties, connections, shared identity and lineage, windows series.
import { Fragment, useMemo } from "react";
import { CoverageReview } from "./CoverageReview";
import { coverageModule, isFinding } from "../editor/coverage-review";
import { EditorService } from "../editor/service";
import { EngineSource } from "../source/engine";
import { Badge, Link, MessageBar, MessageBarBody, Subtitle2, Table, TableBody, TableCell, TableRow, Text, Tree, TreeItem, TreeItemLayout, makeStyles, tokens } from "@fluentui/react-components";
import { propDiff } from "../core/diff";
import { valueText, type Entity, type Rel } from "../core/model";
import { sparkPath } from "../core/windows";
import { countAtOrBefore, formatTime } from "../core/time-axis";
import { formatValue } from "../app/window-hub";
import type { Workspace } from "../app/workspace";
import { dispatch, useStore } from "../state/store";
import type { Selection } from "../state/types";
import { TypeGlyph, useWorkspace } from "./common";
import { WhyState } from "./WhyState";

const useStyles = makeStyles({ col: { display: "flex", flexDirection: "column", rowGap: tokens.spacingVerticalS, padding: tokens.spacingHorizontalM, overflow: "auto" }, mono: { fontFamily: tokens.fontFamilyMonospace, wordBreak: "break-all" } });
const isRel = (x: Entity | Rel): x is Rel => "source" in x;

const go = (graph: string, id: string, kind: Selection["kind"]) => {
  dispatch({ type: "ui/activeGraph", graph });
  dispatch({ type: "select/element", selection: { graph, kind, id } });
  dispatch({ type: "pane/command", graph, command: "focus" });
};

const ElementLink = ({ ws, graph, id, edge = false }: { ws: Workspace; graph: string; id: string; edge?: boolean }) => {
  const g = ws.history(graph)?.graph;
  const stub = g?.stubSlot.get(id);
  const el = edge ? g?.rel(id) : g?.entity(id) ?? (stub !== undefined ? g?.nodes[stub] : undefined);
  const text = el && g ? g.label(el) : id;
  return <Link as="button" title={id} onClick={() => go(graph, id, edge ? "relationship" : "entity")}>{text.length > 28 ? `${text.slice(0, 27)}…` : text}</Link>;
};

const KV = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <Table size="extra-small" aria-label="Properties"><TableBody>{rows.map(([k, v]) => <TableRow key={k}><TableCell style={{ overflowWrap: "anywhere" }}><Text weight="semibold">{k.split(/(?=\.)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</Text></TableCell><TableCell style={{ overflowWrap: "anywhere" }}>{v}</TableCell></TableRow>)}</TableBody></Table>
);

export function Inspector() {
  const s = useStyles();
  const sel = useStore((x) => x.selection);
  const ws = useWorkspace(sel?.graph);
  useStore((x) => x.time);
  const quiet = useStore((x) => x.start.t === "question");
  const base = ws?.source instanceof EngineSource ? ws.source.base : undefined;
  const service = useMemo(() => base ? new EditorService(base) : undefined, [base]);
  if (!ws) return null;
  if (!sel) return <div className={s.col}><Subtitle2 as="h2">Inspector</Subtitle2><Text>Select a node or edge. The same entity is highlighted in every graph of the space.</Text></div>;
  const hist = ws.history(sel.graph);
  if (!hist) return null;
  const pane = ws.pane(sel.graph);
  const stubSlot = sel.kind === "entity" ? hist.graph.stubSlot.get(sel.id) : undefined;
  const el = sel.kind === "entity" ? hist.graph.entity(sel.id) ?? (stubSlot !== undefined ? hist.graph.nodes[stubSlot] : undefined) : hist.graph.rel(sel.id);
  const reference = stubSlot !== undefined ? ws.reference(sel.graph, sel.id) : undefined;
  const change = pane?.highlight ? (sel.kind === "entity" ? pane.highlight.entities.get(sel.id) : pane.highlight.relationships.get(sel.id)) : undefined;
  const subject = el ?? change?.before ?? null;
  const selectedGraph = ws.graphInfo(sel.graph);
  const role = selectedGraph?.role ?? "";
  const coverage = [selectedGraph, ...(selectedGraph?.inputs ?? []).map(id => ws.graphInfo(id))]
    .find(info => info?.descriptor.ontology.id === coverageModule && info.projectionName === "coverage");
  const rulesGraph = coverage?.inputPorts?.rules;
  const rulesFile = rulesGraph ? ws.graphInfo(rulesGraph)?.projectionFile : undefined;
  const rel = ws.related(sel);
  const li = ws.lineageOf(sel);
  const { pending, uncertain, withdrawals } = ws.recordChanges(sel);
  const lineagePending = ws.lineagePending(sel);
  const error = ws.lineageError(sel);
  const partial = ws.partialOf(sel);
  const g = hist.graph;
  const slot = stubSlot ?? (el && !isRel(el) ? g.nodeSlot.get(el.id) : undefined);
  const groups = new Map<string, { dir: string; other: string }[]>();
  if (slot !== undefined) {
    for (const es of g.out[slot]) { const r = g.edges[es]!; groups.set(r.type, [...(groups.get(r.type) ?? []), { dir: "→", other: r.target }]); }
    for (const es of g.inn[slot]) { const r = g.edges[es]!; groups.set(r.type, [...(groups.get(r.type) ?? []), { dir: "←", other: r.source }]); }
  }
  const connectionTarget = (id: string, relationshipType: string, end: "source" | "target") => {
    const local = g.entity(id);
    if (local) return { graph: sel.graph, label: g.label(local) };
    const source = ws.reference(sel.graph, id, { relationshipType, end })?.graph;
    const sourceData = source ? ws.history(source)?.graph : undefined;
    const target = sourceData?.entity(id);
    if (source && sourceData && target) return { graph: source, label: sourceData.label(target) };
    const stub = g.nodes[g.stubSlot.get(id) ?? -1];
    return { graph: sel.graph, label: stub ? g.label(stub) : id };
  };
  return (
    <div className={s.col}>
      <Subtitle2 as="h2">{subject ? <><TypeGlyph {...ws.styleOf(sel.graph, subject.type)} /> {g.label(subject)}</> : sel.id}</Subtitle2>
      <div><Badge color="informative" appearance="outline">{sel.graph}</Badge>{!quiet && <> <code className={s.mono}>{sel.id}</code></>}</div>
      {((!el && ws.cut) || pending) && <Text weight="semibold">Unknown</Text>}
      {pending && <Text>{uncertain ? "Sattle cannot determine if the late change affects this result." : "The calculation for the late change is not complete."}</Text>}
      {withdrawals.map(time => <Text key={time}>Sattle recorded the withdrawal at {time} (capture time).</Text>)}
      {!el && change?.kind === "removed" && <Text>Removed in this revision. Showing the state before the change.</Text>}
      {el && isRel(el) && <Text><ElementLink ws={ws} graph={sel.graph} id={el.source} /> → <ElementLink ws={ws} graph={sel.graph} id={el.target} /></Text>}
      {change && !pending && (
        <>
          <Subtitle2 as="h3">{change.kind === "added" ? "+ added" : change.kind === "removed" ? "− removed" : "Δ changed"} in this revision</Subtitle2>
          {propDiff(change.before, change.after).length === 0 ? <Text>No property differences.</Text> : (
            <KV rows={propDiff(change.before, change.after).map((r) => [r.property, <>{r.before !== null && <del title="before">{r.before}</del>}{r.before !== null && r.after !== null && " → "}{r.after !== null && <ins title="after">{r.after}</ins>}</>])} />
          )}
        </>
      )}
      {stubSlot !== undefined && (
        <>
          <Subtitle2 as="h3">Reference: not in this graph</Subtitle2>
          <Text>{reference?.state === "inOtherGraph" && reference.graph ? `The entity is in graph ${reference.graph}.` : reference ? "No graph holds this entity: relationships name it, nothing created it." : "A relationship names this entity and the graph does not hold it."}</Text>
          {reference?.state === "inOtherGraph" && reference.graph && <Link as="button" onClick={() => go(reference.graph!, sel.id, "entity")}>Open it in {reference.graph}</Link>}
        </>
      )}
      {service && <CoverageReview key={base} service={service} selected={
        el && !isRel(el) && isFinding(el) && hist.atHead && coverage && rulesFile?.endsWith(".gkql.json")
          ? { graph: coverage.id, entity: el, rulesFile } : undefined} />}
      {el && <><Subtitle2 as="h3">{pending ? "Previous properties" : "Properties"}</Subtitle2>{Object.keys(el.props).length ? <KV rows={Object.entries(el.props).map(([k, v]) => [k, valueText(v)])} /> : <Text>No properties.</Text>}</>}
      {slot !== undefined && (
        <>
          <Subtitle2 as="h3">Connections ({g.out[slot].length + g.inn[slot].length})</Subtitle2>
          <Tree aria-label="Connections by relationship type">
            {[...groups].sort().map(([type, list]) => (
              <TreeItem key={type} itemType="branch" value={type}>
                <TreeItemLayout>{type} ({list.length})</TreeItemLayout>
                <Tree>{list.slice(0, 50).map((x, i) => {
                  const target = connectionTarget(x.other, type, x.dir === "→" ? "target" : "source");
                  return <TreeItem key={i} itemType="leaf" value={`${type}${i}`} onClick={() => {
                    go(target.graph, x.other, "entity");
                  }}><TreeItemLayout>{x.dir} {target.label}{target.graph !== sel.graph && <> · {target.graph}</>}</TreeItemLayout></TreeItem>;
                })}</Tree>
              </TreeItem>
            ))}
          </Tree>
        </>
      )}
      {sel.kind === "entity" && ws.graphInfo(sel.graph)?.tree && <WhyState graph={sel.graph} id={sel.id} />}
      <Subtitle2 as="h3">Shared identity and lineage</Subtitle2>
      {error && <Text role="alert">Lineage is incomplete. {error}</Text>}
      {lineagePending && <Text role="status" size={200}>Loading lineage…</Text>}
      {[...rel.identity].map(([graph, keys]) => <Text key={graph}><Badge appearance="outline" color="informative">{graph}</Badge> {[...keys].slice(0, 6).map((k, i) => <Fragment key={k}>{i > 0 && ", "}<ElementLink ws={ws} graph={graph} id={k.slice(2)} edge={k.startsWith("e:")} /></Fragment>)}</Text>)}
      {(partial.below.length > 0 || partial.aboveIn.length > 0 || partial.cutOff) && (
        <MessageBar intent="warning"><MessageBarBody>
          The highlight is partial.{" "}
          {partial.below.length > 0 && `What ${partial.below.length === 1 ? "one element" : `${partial.below.length} elements`} below ${partial.below.length === 1 ? "is" : "are"} made of is known only by its group key (${[...new Set(partial.below.map((x) => x.graph))].join(", ")}). `}
          {partial.aboveIn.length > 0 && `${partial.aboveIn.join(", ")} read${partial.aboveIn.length === 1 ? "s" : ""} this through an aggregate, so what it is part of there is not listed. `}
          {partial.cutOff && "The lookups stopped at the limit for one selection. "}
        </MessageBarBody></MessageBar>
      )}
      {rel.sourceList.length > 0 && <><Text>Derived from:</Text>{rel.sourceList.slice(0, 20).map((x) => <Text key={x.graph + x.key}><Badge appearance="outline" color="informative">{x.graph}</Badge> <ElementLink ws={ws} graph={x.graph} id={x.key.slice(2)} edge={x.key.startsWith("e:")} /></Text>)}</>}
      {rel.sourceList.length > 20 && <Text>Only the first 20 of {rel.sourceList.length} source links are visible.</Text>}
      {[...rel.identity].map(([id, keys]) => keys.size > 6 && <Text key={id}>Only the first 6 of {keys.size} links to {id} are visible.</Text>)}
      {li && !quiet && (
        <KV rows={[["projection", li.projection ?? ""], ["emitted by", li.sink ?? ""], ...(li.rule ? [["rule", `${li.rule}${li.direction ? ` (${li.direction})` : ""}`] as [string, string]] : []), ["operators", li.operators.join(" → ")],
          ...(li.inputs?.length ? [["inputs", li.inputs.join(", ")] as [string, string]] : []),
          ...(li.projectionDigest ? [["projection digest", li.projectionDigest] as [string, string]] : []),
          ...(li.rules?.length ? [["rules", li.rules.join(", ")] as [string, string]] : []),
          ...(li.inputs?.length && !li.records?.length ? [["source records", "Record IDs are unknown."] as [string, string]] : []),
          ...(li.records ?? []).map((r, i): [string, string] => ["record " + (i + 1), [r.source, r.key, r.version, r.sink].filter(Boolean).join(" · ")]),
          ["sources", `${li.sources.length} of ${li.sourceCount}${li.complete ? "" : " (not complete)"}`], ...(li.groupKey ? [["group key", JSON.stringify(li.groupKey)] as [string, string]] : [])]} />
      )}
      {!quiet && !!li?.propertySources?.length && <details>
        <summary>Property sources</summary>
        <Table size="small" aria-label="Property sources"><TableBody>
          {li.propertySources.map((p, i) => <TableRow key={i}>
            <TableCell style={{ overflowWrap: "anywhere" }}>{p.property}</TableCell>
            <TableCell>{p.windowRule && "Window rule · "}{p.extension ? "Extension" : "Creation"} · {p.rule ?? p.sink}
              {!!p.operators?.length && <Text size={200} block>{p.operators.join(" → ")}</Text>}
            </TableCell>
          </TableRow>)}
        </TableBody></Table>
      </details>}
      {!error && !lineagePending && !rel.identity.size && !rel.sourceList.length && <Text>{ws.missingHistory ? "The history for this cut is unavailable." : li || ws.hasCorrespondences ? "This element has no counterpart in another graph." : "This source provides no correspondence data. Only entities with the same id are linked."}</Text>}
      <Series ws={ws} sel={sel} />
    </div>
  );
}

function Series({ ws, sel }: { ws: Workspace; sel: Selection }) {
  const hub = ws.hub(sel.graph);
  if (!hub?.hasData) return null;
  const g = ws.history(sel.graph)!.graph;
  const target = sel.kind === "entity" ? "node" : "edge";
  const slot = target === "node" ? g.nodeSlot.get(sel.id) : g.edgeSlot.get(sel.id);
  const meters = hub.store.metersOf(target);
  if (slot === undefined || meters.length === 0) return <><Subtitle2 as="h3">Windows</Subtitle2><Text>No windows for this {target}.</Text></>;
  const readings = new Map(hub.readings(target, slot).map((r) => [r.meter.id, r]));
  const W = 190, H = 30;
  return (
    <>
      <Subtitle2 as="h3">Windows</Subtitle2>
      {meters.map((m) => {
        const rd = readings.get(m.id);
        const series = hub.store.series(target, m.id, slot);
        const i = countAtOrBefore(series.times, hub.time) - 1;
        const wy = m.warn !== undefined ? H - Math.min(1, Math.max(0, (m.warn - m.min) / (m.max - m.min || 1))) * H : null;
        return (
          <div key={m.id}>
            <Text weight="semibold">{m.label}</Text> {rd ? <Badge color={rd.warn ? "danger" : "informative"}>{rd.warn ? "! " : ""}{formatValue(m, rd.value)}</Badge> : <Text size={200}>no value</Text>}
            <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${m.label} over ${series.values.length} ticks${rd ? `, now ${formatValue(m, rd.value)}` : ""}`}>
              {wy !== null && <line x1="0" x2={W} y1={wy} y2={wy} stroke={tokens.colorPaletteRedForeground1} strokeDasharray="3 3" />}
              <path strokeLinecap="round" d={sparkPath(series.values, W, H, m.min, m.max)} fill="none" stroke={tokens.colorBrandForeground1} strokeWidth="1.5" />
              {series.times.length > 1 && i >= 0 && <line x1={(i / (series.times.length - 1)) * W} x2={(i / (series.times.length - 1)) * W} y1="0" y2={H} stroke="currentColor" />}
            </svg>
            <Text size={200} block>{m.warn !== undefined ? `dashed line: threshold ${formatValue(m, m.warn)}` : "no threshold"}</Text>
          </div>
        );
      })}
      <Text size={200}>A gap in the line indicates a missing value. Window {formatTime(hub.firstTime)} to {formatTime(hub.lastTime)}.</Text>
    </>
  );
}
