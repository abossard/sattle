import { Badge, Button, Field, Select, Text, makeStyles, tokens } from "@fluentui/react-components";
import { useEffect, useState } from "react";
import { cases, edit } from "../../../engine/examples/rattle/cases";
import { at, changes, type Fact } from "../../../engine/examples/rattle/world";
import { cutTime } from "../../src/app/workspace";
import { EngineSource } from "../../src/source/engine";
import { canEditGkqlStructure, readGkql } from "../../src/editor/gkql";
import { storeProjectionText } from "../../src/state/editor-effects";
import { runtime } from "../../src/state/runtime";
import { dispatch, useStore } from "../../src/state/store";
import type { Lesson } from "../../src/tutorial/lessons";
import { lessons } from "./guide-pack";
import { answer, difference } from "./oracle";

const useStyles = makeStyles({
  panel: { display: "flex", flexDirection: "column", gap: "12px", overflow: "auto", padding: "16px", borderRight: `1px solid ${tokens.colorNeutralStroke2}` },
  actions: { display: "flex", flexWrap: "wrap", gap: "6px" },
  result: { borderLeft: `3px solid ${tokens.colorBrandStroke1}`, paddingLeft: "10px", overflowWrap: "anywhere" },
});

const script = changes();

type Result = { revision: string; issue: string | null; count: number; expected: number; digest: string };

export default function Rattle({ lesson }: { lesson: Lesson }) {
  const styles = useStyles();
  const index = lessons.indexOf(lesson);
  const item = cases[index];
  const game = useStore(s => s.load.status === "ready" && runtime.ws?.info.id === "rattle");
  const view = useStore(s => s.view);
  const editor = useStore(s => s.editor);
  const graph = lesson.projection!;
  const file = "rattle." + graph + ".gkql.json";
  const projection = "d:rattle/projection:" + graph;
  const ready = game && editor.phase.t === "ready" && !editor.phase.work;
  const [choice, setChoice] = useState<string | number>(item.start);
  const [hint, setHint] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [badge, setBadge] = useState(() => localStorage.getItem(lesson.id));
  const source = runtime.ws?.source;
  const cuts = source?.evidence?.filter(c => c.input === "Rows") ?? [];
  const [shown, setShown] = useState(0);
  const bad = results.findIndex(r => r.issue);
  const active = cuts[shown];

  const select = () => {
    dispatch({ type: "ui/view", view: "editor" });
    dispatch({ type: "editor/projection", module: "rattle", projection });
  };
  useEffect(() => {
    if (game && view === "editor" && editor.phase.t === "ready" && editor.projection !== projection) select();
  }, [game, editor.phase.t, lesson]);
  useEffect(() => { setResults([]); setError(""); }, [editor.version]);

  const inspect = (i: number) => {
    const cut = cuts[i];
    setShown(i);
    dispatch({ type: "ui/activeGraph", graph: "world" });
    dispatch({ type: "time/seek", t: cutTime(cut), cut: cut.cut });
    dispatch({ type: "ui/view", view: "data" });
  };

  async function run(apply: boolean) {
    const session = runtime.session;
    if (!session || !ready || !(source instanceof EngineSource)) return;
    setBusy(true);
    setResults([]);
    setError("");
    try {
      const text = session.texts[file];
      const local = session.recoveredText()[file];
      if (local !== undefined && local !== text) throw new Error("Select Check & store before you continue.");
      if (apply) {
        if (!canEditGkqlStructure(text)) throw new Error("Use the GKQL text to preserve exact numbers.");
        const refused = await storeProjectionText(file, edit(readGkql(text), item, choice), dispatch);
        if (refused) throw new Error(refused);
        select();
        return;
      }
      if (!session.ok) throw new Error("Correct the problems in the draft first.");
      const run = source.space?.run;
      if (!run || !source.evidenceComplete || cuts.length !== script.length)
        throw new Error("The input history is incomplete. Open the Rattle example again.");
      const version = session.version;
      const state = new Map<string, Fact>();
      const history: Result[] = [];
      let rows = 0;
      for (const [i, cut] of cuts.entries()) {
        for (const fact of script[i]) {
          const id = fact.kind + "/" + fact.tag;
          rows += !fact.removed && state.has(id) ? 2 : 1;
          if (fact.removed) state.delete(id); else state.set(id, fact);
        }
        const { scope, graphs } = await session.preview({
          graphs: [graph], include: ["snapshots", "counts"], limit: "20000", scope: { run, cut: cut.cut },
        });
        if (session !== runtime.session || session.version !== version || runtime.ws?.source !== source)
          throw new Error("The draft or input changed. Check the answer again.");
        const g = graphs.find(g => g.id === graph);
        if (!scope.complete || scope.cut !== cut.cut || scope.run !== run || scope.rows !== String(rows)
          || scope.logicalTime !== at(i) || cut.logicalTime !== at(i) || cut.revisions.world !== String(i + 1)
          || cut.partialWindows.length || !g?.snapshot || g.truncated || !g.digest)
          throw new Error("The preview is incomplete or the inputs differ. No score is available.");
        const target = answer(index, [...state.values()]);
        const issue = await difference(target, g.snapshot);
        history.push({ revision: cut.revisions.world, issue, count: g.snapshot.entities.length + g.snapshot.relationships.length, expected: target.length, digest: g.digest });
        setResults([...history]);
        if (i === 0 && issue) break;
      }
      setShown(Math.max(0, history.findIndex(r => r.issue)));
      if (history.every(r => !r.issue)) {
        const award = hint ? "Kept up" : "Kept up without hints";
        setBadge(award);
        localStorage.setItem(lesson.id, award);
      }
    } catch (e) {
      setResults([]);
      setError((e as Error).message);
    } finally { setBusy(false); }
  }

  return <aside aria-label="Rattle in Sattle" className={styles.panel}>
    <Text as="h2" size={500} weight="semibold">Rattle in Sattle</Text>
    <Field label="Case"><Select disabled={busy} value={lesson.id} onChange={(_, d) => {
      dispatch({ type: "ui/guide", lesson: d.value });
      dispatch({ type: "ui/view", view: "editor" });
    }}>{lessons.map((l, i) => <option key={l.id} value={l.id}>{i}. {l.title}</option>)}</Select></Field>
    {badge && <Badge color="success">{badge}</Badge>}
    <Text weight="semibold">{index < 6 ? "A · Chemistry" : index < 10 ? "B · The ark" : index < 14 ? "C · Time" : "D · Graphs"}</Text>
    <Text>{item.letter}</Text>
    {!game ? <Text>Start the Rattle example. Select its engine as the data source.</Text> : <>
      <div className={styles.actions}>
        <Button disabled={busy || !active} onClick={() => inspect(shown)}>Inspect input</Button>
        <Button disabled={busy} onClick={select}>Edit rule</Button>
      </div>
      <Text>Change <strong>{item.operation}</strong> and select Apply setting. You can also edit the graph or GKQL and select Check &amp; store.</Text>
      <Field label={item.setting}>
        <Select disabled={busy} value={String(choice)} onChange={(_, d) => setChoice(item.options.find(x => String(x) === d.value)!)}>
          {item.options.map(x => <option key={x} value={String(x)}>{x}</option>)}
        </Select>
      </Field>
      <div className={styles.actions}>
        <Button disabled={!ready || busy} onClick={() => void run(true)}>Apply setting</Button>
        <Button appearance="primary" disabled={!ready || busy} onClick={() => void run(false)}>Check answer</Button>
        {!hint && <Button disabled={busy} onClick={() => setHint(true)}>Hint</Button>}
      </div>
      {hint && <Text>{item.hint}</Text>}
      {error && <Text role="alert">{error}</Text>}
      <div role="status">{busy ? `Checking revision ${Math.min(results.length + 1, cuts.length)}` : bad >= 0 ?
        `First difference at revision ${results[bad].revision}` : results.length === script.length ? "All revisions match." : "Check the first answer and then the changes."}</div>
      <div className={styles.actions}>{results.map((item, i) =>
        <Button key={item.revision} size="small" aria-pressed={i === shown} onClick={() => inspect(i)}>
          <Badge color={item.issue ? "danger" : "success"}>{item.revision} {item.issue ? "Error" : "Pass"}</Badge>
        </Button>)}</div>
      {results[shown] && <div className={styles.result}>
        <Text block weight="semibold">Revision {results[shown].revision}</Text>
        <Text block>{results[shown].count} elements. Expected {results[shown].expected}.</Text>
        <Text block>{results[shown].issue ?? "The graph matches."}</Text>
        <details><summary>Graph digest</summary><code>{results[shown].digest}</code></details>
      </div>}
      <details open={bad >= 0}><summary>Input changes at revision {shown + 1}</summary>
        {script[shown].filter(f => item.evidence.includes(f.kind)).slice(0, 12).map(f =>
          <Text block key={f.kind + f.tag}>{f.removed ? "Remove " : ""}{f.kind} {f.tag} {Object.entries(f).filter(([key]) => !["kind", "tag", "removed", "rank"].includes(key)).map(([k, v]) => k + " " + v).join(" · ")}</Text>)}
        <Text block size={200}>Up to 12 changes. Select Inspect input for the graph.</Text>
      </details>
    </>}
  </aside>;
}
