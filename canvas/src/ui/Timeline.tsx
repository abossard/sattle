// One shared time axis: revisions at commit time, window frames at window start. Fluent Slider and toolbar, all through actions.
import { Badge, Button, Field, Select, Slider, SpinButton, Text, Toolbar, ToolbarButton, makeStyles, tokens } from "@fluentui/react-components";
import { ChevronLeft20Regular, ChevronRight20Regular, Next20Regular, Pause20Regular, Play20Regular, Previous20Regular } from "@fluentui/react-icons";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cutTime } from "../app/workspace";
import { countAtOrBefore, formatTime } from "../core/time-axis";
import type { StreamControls as Controls } from "../source/types";
import { dispatch, useStore } from "../state/store";
import { emptyFilter } from "../state/types";
import { useWorkspace } from "./common";

const useStyles = makeStyles({ bar: { display: "flex", flexDirection: "column", rowGap: tokens.spacingVerticalXS, padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalM}`, borderTop: `1px solid ${tokens.colorNeutralStroke2}` }, row: { display: "flex", alignItems: "center", columnGap: tokens.spacingHorizontalS, flexWrap: "wrap" }, grow: { flexGrow: 1, minWidth: "120px" } });

function StreamControls({ ctl, sourceId }: { ctl: Controls; sourceId: string }) {
  const s = useStyles();
  useSyncExternalStore((cb) => ctl.onChange(cb), () => `${ctl.state}|${ctl.speed}|${ctl.delivered}|${ctl.total}`);
  return (
    <div className={s.row} role="group" aria-label="Simulated stream">
      <Text weight="semibold">Simulated stream</Text>
      <Button size="small" icon={ctl.state === "playing" ? <Pause20Regular /> : <Play20Regular />} disabled={ctl.state === "ended" || ctl.total === 0} onClick={() => (ctl.state === "playing" ? ctl.pause() : ctl.play())}>{ctl.state === "playing" ? "Pause" : "Play"}</Button>
      <Button size="small" disabled={ctl.state === "ended"} onClick={() => ctl.step()}>Step</Button>
      <Button size="small" onClick={() => dispatch({ type: "source/opening", id: sourceId })}>Reset</Button>
      <Field label="patches/s" orientation="horizontal"><SpinButton size="small" value={ctl.speed} min={0.1} max={60} step={0.5} onChange={(_, d) => d.value && ctl.setSpeed(d.value)} /></Field>
      <Text size={200}>{ctl.delivered}/{ctl.total} delivered · {ctl.state}</Text>
    </div>
  );
}

/** How long Play shows a revision, which a person reads, and a window, which flows. */
const REVISION_MS = 1000, WINDOW_MS = 300;

/** `visible`: the graphs on the screen, when `graph` is not the only one. */
export function Timeline({ graph, visible = [graph], compact = false }: { graph: string; visible?: string[]; compact?: boolean }) {
  const s = useStyles();
  const ws = useWorkspace(graph);
  const time = useStore((x) => x.time);
  const sourceId = useStore((x) => x.sourceId);
  const fs = useStore((x) => x.filters[graph]) ?? emptyFilter();
  const [playing, setPlaying] = useState(false);
  const points = ws?.axisPoints() ?? [0];
  const index = Math.max(0, countAtOrBefore(points, time.now) - 1);
  const go = (i: number) => dispatch({ type: "time/seek", t: points[Math.max(0, Math.min(i, points.length - 1))] });
  // Play passes over the points at which nothing visible changes; after the last change it stops. Each answer to a seek is a new `time`, so the
  // timer is armed again even when the shown time, and with it the next change, stayed where it was
  const next = playing ? ws?.nextChange(visible) ?? null : null;
  useEffect(() => {
    if (!playing) return;
    if (!next) { setPlaying(false); return; }
    const t = setTimeout(() => dispatch({ type: "time/seek", t: next.t, ...(next.cut ? { cut: next.cut } : {}) }), next.revision ? REVISION_MS : WINDOW_MS);
    return () => clearTimeout(t);
  }, [playing, next?.t, next?.cut, time]);
  if (!ws) return null;
  const hist = ws.history(graph);
  if (!hist) return null;
  const pt = ws.patchTimes(graph);
  const cut = ws.cut;
  const sameTime = ws.source.evidence?.filter(c => cutTime(c) === time.now) ?? [];
  const indexOfCut = cut && ws.source.evidence ? ws.source.evidence.findIndex(c => c.cut === cut.cut) : -1;
  const previous = ws.source.evidence?.[indexOfCut - 1];
  const gaps = cut?.partialWindows.filter(p => p.graph === graph) ?? [];
  const noChange = cut && (previous?.revisions[graph] ?? "0") === cut.revisions[graph];
  const referenceError = ws.referenceErrors?.get(graph);
  const rev = ws.missingHistory ? `${cut?.revisions[graph] ?? "0"} unavailable` : hist.revisionAt(hist.cursor);
  const text = `${formatTime(time.now)} · rev ${rev}${time.following && ws.source.controls ? " · live" : ""}`;
  const c = !noChange && hist.cursor > 0 ? hist.changesBetween(hist.cursor - 1, hist.cursor) : null;
  const k = { added: 0, removed: 0, changed: 0 };
  if (c) { for (const x of c.entities.values()) k[x.kind]++; for (const x of c.relationships.values()) k[x.kind]++; }
  const ctl = ws.source.controls;
  return (
    <div className={s.bar} role="group" aria-label={`Time of the graph space${compact ? ` for ${graph}` : ""}`}>
      {ctl && !compact && <StreamControls ctl={ctl} sourceId={sourceId} />}
      <div className={s.row}>
        <Toolbar size="small" aria-label="Time navigation">
          <ToolbarButton aria-label="Start" icon={<Previous20Regular />} disabled={index === 0} onClick={() => go(0)} />
          <ToolbarButton aria-label="Previous point in time" icon={<ChevronLeft20Regular />} disabled={index === 0} onClick={() => go(index - 1)} />
          <ToolbarButton aria-label={playing ? "Pause" : "Play"} aria-pressed={playing} icon={playing ? <Pause20Regular /> : <Play20Regular />} disabled={!playing && !ws.nextChange(visible, "start")} onClick={() => { if (!playing && !ws.nextChange(visible)) go(0); setPlaying(!playing); }} />
          <ToolbarButton aria-label="Next point in time" icon={<ChevronRight20Regular />} disabled={index >= points.length - 1} onClick={() => go(index + 1)} />
          <ToolbarButton aria-label="Latest" icon={<Next20Regular />} disabled={index >= points.length - 1 && time.following} onClick={() => go(points.length - 1)} />
        </Toolbar>
        <Slider className={s.grow} min={0} max={Math.max(points.length - 1, 0)} step={1} value={index} disabled={points.length <= 1} aria-label="Time of the graph space: revision and windows" aria-valuetext={`${formatTime(time.now)}, revision ${rev}`} onChange={(_, d) => go(d.value)} />
        <Text title={!cut && pt.source !== "source" ? "This source gives no commit time for (some) revisions: those are placed by order on the windows." : "Revisions at commit time, windows at window start."}>{text}{!cut && !compact && pt.source !== "source" ? (pt.source === "ordinal" ? " · revisions placed by order" : " · some revisions placed by order") : ""}</Text>
      </div>
      {cut && <div className={s.row}>
        {sameTime.length > 1 ? <Field label="Cut" orientation="horizontal">
          <Select size="small" value={cut.cut} onChange={(_, d) => dispatch({ type: "time/seek", t: time.now, cut: d.value })}>
            {sameTime.map(c => <option key={c.cut} value={c.cut}>{c.cut}</option>)}
          </Select>
        </Field> : <Text>Cut {cut.cut}</Text>}
        <Text>{cut.logicalTime ?? "No clock advance"} · Input rows {cut.rows} · Late rows {cut.lateRows}</Text>
        {cut.input && <Text>{cut.input}{cut.source ? " · " + cut.source : cut.sources ? " · " + cut.sources.join(", ") : ""}{cut.catalogRevision ? " · Catalog revision " + cut.catalogRevision : ""}</Text>}
        {cut.from && cut.until && <Text>{cut.from} to {cut.until}</Text>}
        {cut.receipt?.accepted === false && <Badge color="warning">Rejected receipt</Badge>}
        {noChange && <Text>No graph change at this cut.</Text>}
        {!ws.missingHistory && !hist.graph.nodeCount && !hist.graph.edgeCount && gaps.length > 0 && <Text weight="semibold">Unknown</Text>}
        {gaps.map(g => <Badge key={g.windowStart + g.reason} appearance="outline" color="warning">
          {g.until ? `Gap from ${g.windowStart} until ${g.until}` : `Gap at ${g.windowStart}`} · {g.reason} · {g.count === "0" ? "Count unknown" : g.count}
          {g.reason.split("+").includes("historyUnavailable") && " · Unknown for this window"}
        </Badge>)}
      </div>}
      {cut?.receipt && <details>
        <summary>Source receipt</summary>
        <pre aria-label="Receipt fields" tabIndex={0} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: "10rem", overflowY: "auto" }}>
          {JSON.stringify(cut.receipt, null, 2)}
        </pre>
      </details>}
      {ws.source.incompleteCapture ? <Text role="alert">Capture interrupted. Replay the original input in a new store.</Text>
        : ws.source.evidenceComplete === false && <Text role="alert">The first cuts are unavailable.</Text>}
      {ws.missingHistory && <Text role="alert">The graph history for this cut is unavailable.</Text>}
      {referenceError && <Text role="alert">The references are incomplete. {referenceError}</Text>}
      {!compact && !ws.missingHistory && !noChange && (
        <div className={s.row}>
          {([["+", k.added, "added"], ["−", k.removed, "removed"], ["Δ", k.changed, "changed"]] as const).map(([glyph, n, word]) => <Badge key={word} appearance={n ? "outline" : "ghost"} color="informative">{glyph} {n} {word}</Badge>)}
          {hist.cursor > 0 && <Text size={200}>cause {hist.patches[hist.cursor - 1].cause.inputs.join(", ")} · catalog revision {hist.patches[hist.cursor - 1].cause.configurationVersion}</Text>}
          <span style={{ flexGrow: 1 }} />
          <Field label="Highlight" orientation="horizontal"><Select size="small" value={fs.hlMode} onChange={(_, d) => dispatch({ type: "filter/set", graph, filter: { hlMode: d.value as typeof fs.hlMode } })}><option value="step">This revision</option><option value="since">Since revision…</option><option value="off">Off</option></Select></Field>
          {fs.hlMode === "since" && <Select size="small" aria-label="Compare against revision" value={String(fs.hlSince)} onChange={(_, d) => dispatch({ type: "filter/set", graph, filter: { hlSince: Number(d.value) } })}>{Array.from({ length: hist.length + 1 }, (_, i) => <option key={i} value={i}>rev {hist.revisionAt(i)}</option>)}</Select>}
        </div>
      )}
    </div>
  );
}
