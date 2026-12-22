import { useEffect, useRef, useState } from "react";
import { propDiff } from "../../../src/core/diff";
import { valueText, type Entity, type Rel } from "../../../src/core/model";
import "./result.css";

export type ResultGraph = {
  id: string; digest: string; entities: Entity[]; relationships: Rel[];
  writes?: { element: string; sink: string; weight: string; cells: Record<string, string> }[];
  lineage?: { element: string; sink: string; rule: string | null; sources: { graph: string; element: string; role: string }[];
    records: { source: string; key: string; version: string }[]; complete: boolean }[];
};

const tag = (e: Entity) => e.props.tag ? valueText(e.props.tag) : e.id;
const elements = (g?: ResultGraph) => new Map<string, Entity | Rel>(g ? [...g.entities, ...g.relationships].map(e => [e.id, e]) : []);
const cells = (row: Record<string, string>) => Object.entries(row).map(([k, v]) => k + " " + (v || '""')).join(" · ");
const first = new Set(["Board", "Receipt", "Warning", "Species", "Hive", "Water", "Ticket"]);
const order = new Intl.Collator("en", { numeric: true });

function Paths({ input, selected, follow }: {
  input: ResultGraph; selected: Entity | Rel; follow: (element: string, graph: string) => void;
}) {
  const food = selected.type === "DependsOn";
  const map = new Map(input.entities.filter(e => e.type === (food ? "Species" : "Station")).map(e => [e.id, tag(e)]));
  const start = "source" in selected ? map.get(selected.source) : selected.props.station ? valueText(selected.props.station) : tag(selected);
  const end = "target" in selected ? map.get(selected.target) : selected.props.blame && valueText(selected.props.blame);
  if (!start || !end || end === "Unknown") return null;
  const links = input.relationships.filter(r => r.type === (food ? "Eats" : "Track"));
  const paths: string[][] = [];
  const visit = (path: string[]) => {
    const last = path[path.length - 1];
    if (map.get(last) === end) paths.push(path);
    else if (path.length <= (food ? 8 : 16))
      for (const e of links) if (e.source === last && !path.includes(e.target)) visit([...path, e.target]);
  };
  for (const [id, label] of map) if (label === start) visit([id]);
  return <div className="result-evidence">
    <b>{food ? "Food paths in the pond" : "Tracks to the alarm"}</b>
    {!paths.length && <span>No path within the limit.</span>}
    {paths.map(path => <div className="result-links" key={path.join("/")}>
      {path.map((id, i) => <span key={id}>{i > 0 && "→ "}
        <button onClick={() => follow(id, input.id)}>{map.get(id)}</button>
      </span>)}
    </div>)}
  </div>;
}

export default function Result({ graphs, graph, selectGraph, previous, selection, select, record }: {
  graphs: ResultGraph[]; graph: string; selectGraph: (id: string) => void; previous?: ResultGraph; selection: string; select: (id: string) => void;
  record: (source: string, key: string, version: string) => void;
}) {
  const [rows, showRows] = useState(false);
  const [search, setSearch] = useState("");
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => { setSearch(""); }, [graph]);
  useEffect(() => {
    const panel = scene.current, button = panel?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!button || !panel) return;
    const top = button.offsetTop;
    if (top < panel.scrollTop || top + button.offsetHeight > panel.scrollTop + panel.clientHeight)
      panel.scrollTop = top - 8;
  }, [graph, rows, selection]);
  const current = graphs.find(g => g.id === graph);
  if (!current) return <p className="result-empty">No result for this graph yet.</p>;
  const compare = previous?.id === graph;
  const now = elements(current), before = elements(compare ? previous : undefined);
  const changes = new Map<string, string>();
  if (compare) {
    for (const [id, e] of now) {
      const earlier = before.get(id);
      if (!earlier) changes.set(id, "Added");
      else if (propDiff(earlier, e).length) changes.set(id, "Changed");
    }
    for (const id of before.keys()) if (!now.has(id)) changes.set(id, "Removed");
  }
  const all = new Map([...before, ...now]);
  const names = new Map<string, number>();
  for (const e of all.values()) if (!("source" in e)) {
    const k = e.type + "/" + tag(e);
    names.set(k, (names.get(k) ?? 0) + 1);
  }
  const name = (id: string) => {
    const e = all.get(id);
    if (!e) return id;
    const label = tag(e);
    return (names.get(e.type + "/" + label) ?? 0) > 1 ? label + " · " + id.slice(-6) : label;
  };
  const caption = (e: Entity | Rel) => "source" in e ? name(e.source) + " → " + name(e.target) : name(e.id);
  const items = [...all.values()].sort((a, b) => Number(changes.has(b.id)) - Number(changes.has(a.id))
    || Number(first.has(b.type)) - Number(first.has(a.type)) || Number("source" in a) - Number("source" in b)
    || order.compare(caption(a), caption(b)));
  const query = search.trim().toLowerCase();
  const visible = items.filter(e => !query || [e.type, caption(e), ...Object.values(e.props).map(valueText)].join(" ").toLowerCase().includes(query));
  const selected = visible.find(e => e.id === selection) ?? visible[0] ?? items[0];
  if (!selected) return <p className="result-empty">This graph has no elements at this revision.</p>;
  const id = selected.id;
  const active = now.has(id) ? current : previous;
  const edge = active?.relationships.find(r => r.id === id);
  const evidence = active?.lineage?.find(l => l.element === id);
  const related = active?.relationships.filter(r => r.source === id || r.target === id) ?? [];
  const writes = active?.writes?.filter(w => w.element === id) ?? [];
  const route = selected.type === "DependsOn" ? "harbor" : ["Signal", "Board"].includes(selected.type) ? "signals" : null;
  const input = graphs.find(g => g.id === route);
  const follow = (element: string, target = graph) => {
    select(element);
    showRows(false);
    setSearch("");
    if (target !== graph) selectGraph(target);
  };
  const output = current.writes?.filter(w => !query || (w.sink + " " + cells(w.cells)).toLowerCase().includes(query)) ?? [];
  const scale = Math.max(1, ...current.entities.map(e => e.props.mass ? Number(valueText(e.props.mass)) || 0 : 0));
  return <div className="rattle-result">
    <div className="result-tools">
      <button aria-pressed={!rows} onClick={() => { showRows(false); setSearch(""); }}>Elements ({now.size})</button>
      <button aria-pressed={rows} onClick={() => { showRows(true); setSearch(""); }}>Output rows ({current.writes?.length ?? 0})</button>
      {(items.length > 8 || search) && <input type="search" aria-label="Find in the result" placeholder="Find" value={search} onChange={e => setSearch(e.target.value)} />}
    </div>
    {compare && <span>{changes.size ? [...new Set(changes.values())].map(kind => kind + " " + [...changes.values()].filter(v => v === kind).length).join(" · ") : "No changes."}</span>}
    <div ref={scene} className={rows ? "result-rows" : "result-scene"} aria-label={rows ? "Output rows" : "Graph elements"} role="group">
      {rows ? output.map((row, i) =>
        <button key={i} onClick={() => follow(row.element)} aria-pressed={row.element === id}>
          <b>{row.sink} × {row.weight}</b> {cells(row.cells)}
        </button>) : visible.map(e => {
        const { color, contents, symbol, mass, formula, total, groupTag, sex, borrower, gain, flag, condition, grams, aspect, amount, title,
          event, action, species, street, shipment, book, destination, blame, alarm, units, tick } = e.props;
        const display = [contents, formula, groupTag, sex, action, borrower, condition, title, amount, species, street, shipment, book, destination, blame].filter(Boolean).map(valueText);
        if (color) display.push(valueText(color));
        if (mass) display.push("mass " + valueText(mass));
        if (total) display.push("total " + valueText(total));
        if (gain) display.push("gain " + valueText(gain) + " g");
        if (grams) display.push(valueText(grams) + " g");
        if (units) display.push(valueText(units) + " units");
        if (tick) display.push("tick " + valueText(tick));
        if (alarm) display.push("alarm " + valueText(alarm));
        return <button key={e.id} data-type={e.type} data-change={changes.get(e.id)} aria-pressed={e.id === id} onClick={() => select(e.id)}>
          <small>{e.type}{event && " · " + valueText(event)}{changes.has(e.id) && " · " + changes.get(e.id)}</small>
          {symbol && <span className="result-atom">{valueText(symbol)}</span>}
          <strong>{caption(e)}</strong>
          {(flag || aspect) && <span className="result-lamp" data-value={valueText(flag ?? aspect)}>{valueText(flag ?? aspect)}</span>}
          {display.length > 0 && <span>{color && <i data-color={valueText(color)} />}{display.join(" · ")}</span>}
          {mass && <span className="result-weight" aria-hidden="true"><span style={{ width: Math.max(0, Number(valueText(mass)) / scale * 100) + "%" }} /></span>}
        </button>;
      })}
      {!(rows ? output : visible).length && <span>{query ? "No match." : "No output rows."}</span>}
    </div>
    {(visible.length > 0 || rows) && <section className="result-inspector" aria-label="Selected element">
      <div><b>{selected.type} {caption(selected)}</b> {changes.get(id)}</div>
      {edge && <div className="result-links">
        <button disabled={!all.has(edge.source)} onClick={() => follow(edge.source)}>From {name(edge.source)}</button>
        <button disabled={!all.has(edge.target)} onClick={() => follow(edge.target)}>To {name(edge.target)}</button>
      </div>}
      <dl>{Object.entries(selected.props).map(([key, v]) => <div key={key}><dt>{key}</dt><dd>{valueText(v) || '""'}</dd></div>)}</dl>
      {changes.get(id) === "Changed" && propDiff(before.get(id)!, selected).map(d =>
        <div key={d.property}>{d.property} · {d.before ?? "absent"} → {d.after ?? "absent"}</div>)}
      {input && now.has(id) && <Paths input={input} selected={selected} follow={follow} />}
      {related.length > 0 && <div className="result-links">{related.map(e =>
        <button key={e.id} onClick={() => follow(e.id)}>{e.type} {caption(e)}</button>)}</div>}
      {writes.length > 0 && <div className="result-evidence"><b>Rows for this result</b>
        {writes.map((w, i) => <div key={i}><code>{w.sink} × {w.weight}</code> {cells(w.cells)}</div>)}
      </div>}
      {evidence && <div className="result-evidence">
        {evidence.rule && <div>Rule <code>{evidence.rule}</code></div>}
        {evidence.records.map((r, i) => <button type="button" key={i} disabled={r.source === "unknown"} onClick={() => record(r.source, r.key, r.version)}>
          Open record {r.key} from {r.source}{r.version !== "unknown" && " at " + r.version.slice(11,16)}
        </button>)}
        {now.has(id) && <div className="result-links">{graphs.map(g => {
          if (g.id === graph) return null;
          const linked = elements(g);
          const sources = evidence.sources.filter(s => s.graph === g.id);
          const targets = g.lineage?.filter(l => l.sources.some(s => s.graph === graph && s.element === id)) ?? [];
          if (!sources.length && !targets.length && linked.has(id))
            return <button key={g.id} onClick={() => follow(id, g.id)}>Same ID in {g.id}</button>;
          return [...sources, ...targets].map(({ element }, i) => {
            const item = linked.get(element);
            if (!item) return null;
            const label = "source" in item ? [item.source, item.target].map(k => linked.has(k) ? tag(linked.get(k)!) : k).join(" → ") : tag(item);
            return <button key={i} onClick={() => follow(element, g.id)}>
              {i < sources.length ? "From" : "To"} {g.id} · {item.type} {label}
            </button>;
          });
        })}</div>}
        {!evidence.complete && <span>Some inputs are unknown.</span>}
      </div>}
      <details><summary>Element ID and graph digest</summary><code>{id}<br />{active?.digest}</code></details>
    </section>}
  </div>;
}
