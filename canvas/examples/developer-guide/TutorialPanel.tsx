import { Badge, Button, Field, Link, Select, Text, makeStyles, tokens } from "@fluentui/react-components";
import { ArrowLeft16Regular, ArrowRight16Regular, Copy16Regular, Dismiss16Regular } from "@fluentui/react-icons";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { valueText, type Entity } from "../../src/core/model";
import { field } from "../../src/editor/coverage-review";
import { foldPolicy, readGkql } from "../../src/editor/gkql";
import { LESSONS, lessonOf, sourceForLesson, type Lesson, type Step } from "../../src/tutorial/lessons";
import { colorValueOf } from "../../src/app/color-by";
import type { Role } from "../../src/source/presentation";
import { darkTheme, lightTheme } from "../../src/render/theme";
import { runtime } from "../../src/state/runtime";
import { dispatch, useStore } from "../../src/state/store";
import type { View } from "../../src/state/types";
import { formatHash } from "../../src/state/url";
import { useRevision } from "../../src/ui/common";
import recordAdapter from "../../../engine/src/Sattle.Runtime/RecordAdapter.cs?raw";
import documentModule from "../../../engine/tutorial/sattle.doc.module.gkql.json?raw";
import health from "../../../engine/tutorial/tutorial.health.gkql.json?raw";
import ingest from "../../../engine/tutorial/tutorial.ingest.gkql.json?raw";
import inventory from "../../../engine/tutorial/tutorial.inventory.gkql.json?raw";
import tutorialModule from "../../../engine/tutorial/tutorial.module.gkql.json?raw";
import policy from "../../../engine/tutorial/tutorial.policy.gkql.json?raw";
import report from "../../../engine/tutorial/tutorial.report.gkql.json?raw";
import signals from "../../../engine/tutorial/tutorial.signals.gkql.json?raw";
import tree from "../../../engine/tutorial/tutorial.tree.gkql.json?raw";
import workloadHealth from "../../../engine/tutorial/tutorial.workloadHealth.gkql.json?raw";

const sources: Readonly<Record<string, string>> = {
  "RecordAdapter.cs": recordAdapter,
  "sattle.doc.module.gkql.json": documentModule,
  "tutorial.health.gkql.json": health,
  "tutorial.ingest.gkql.json": ingest,
  "tutorial.inventory.gkql.json": inventory,
  "tutorial.module.gkql.json": tutorialModule,
  "tutorial.policy.gkql.json": policy,
  "tutorial.report.gkql.json": report,
  "tutorial.signals.gkql.json": signals,
  "tutorial.tree.gkql.json": tree,
  "tutorial.workloadHealth.gkql.json": workloadHealth,
  ...Object.fromEntries(Object.entries(import.meta.glob<string>([
    "../../../engine/standard/flows/definitions/sattle.flow.discover.gkql.json",
    "../../../engine/standard/coverage/sattle.coverage.coverage.gkql.json",
    "../../../engine/examples/kiln/workshop.{rating,impact,progress}.gkql.json",
  ], { eager: true, query: "?raw", import: "default" })).map(([path, code]) => [path.split("/").at(-1), code])),
};

const useStyles = makeStyles({
  panel: { display: "grid", gridTemplateRows: "auto minmax(0, 1fr) auto", minHeight: 0, backgroundColor: tokens.colorNeutralBackground2, borderRight: `1px solid ${tokens.colorNeutralStroke2}`, "@media (max-width: 860px)": { borderRight: "none", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` } },
  header: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "end", columnGap: tokens.spacingHorizontalXS, padding: tokens.spacingHorizontalM, borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  picker: { minWidth: 0, "& select": { width: "100%", minWidth: 0 } },
  body: { minWidth: 0, overflow: "auto", padding: tokens.spacingHorizontalM },
  title: { marginTop: 0, marginBottom: tokens.spacingVerticalS, fontSize: tokens.fontSizeBase500, lineHeight: tokens.lineHeightBase500, fontWeight: tokens.fontWeightSemibold },
  goal: { display: "block", marginTop: 0, marginBottom: tokens.spacingVerticalXS },
  flow: { listStyle: "none", display: "grid", alignItems: "center", justifyItems: "center", margin: `${tokens.spacingVerticalL} 0`, padding: tokens.spacingHorizontalM, border: `1px solid ${tokens.colorNeutralStroke2}`, backgroundColor: tokens.colorNeutralBackground1 },
  flowPair: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: tokens.spacingHorizontalXS },
  level: { display: "grid", justifyItems: "center", gap: tokens.spacingVerticalXXS, width: "100%" },
  nodes: { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: tokens.spacingHorizontalXS, width: "100%" },
  node: { display: "inline-flex", alignItems: "center", gap: tokens.spacingHorizontalXS, "::before": { content: '""', width: "8px", height: "8px", flexShrink: 0, backgroundColor: `var(--role, ${tokens.colorNeutralForeground1})` }, border: `1px solid ${tokens.colorNeutralStroke1}`, padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`, backgroundColor: tokens.colorNeutralBackground2, fontWeight: tokens.fontWeightSemibold },
  arrow: { color: tokens.colorNeutralForeground2, lineHeight: tokens.lineHeightBase300 },
  buttons: { display: "flex", flexWrap: "wrap", gap: tokens.spacingHorizontalXS, margin: `${tokens.spacingVerticalS} 0` },
  details: { marginTop: tokens.spacingVerticalM, "& > summary": { cursor: "pointer", fontWeight: tokens.fontWeightSemibold, overflowWrap: "anywhere" } },
  model: { listStyle: "none", display: "grid", gap: tokens.spacingVerticalXS, margin: `${tokens.spacingVerticalXS} 0`, padding: 0 },
  modelPart: { display: "grid", gridTemplateColumns: "8px minmax(0, 1fr)", columnGap: tokens.spacingHorizontalS, alignItems: "center", "::before": { content: '""', width: "8px", height: "8px", flexShrink: 0, backgroundColor: `var(--role, ${tokens.colorNeutralForeground1})`, gridRow: "1" }, "& > *": { gridColumn: "2" } },
  codeGroup: { marginTop: tokens.spacingVerticalS },
  code: { margin: `${tokens.spacingVerticalXS} 0`, padding: tokens.spacingHorizontalS, overflow: "auto", maxHeight: "240px", backgroundColor: tokens.colorNeutralBackground1, border: `1px solid ${tokens.colorNeutralStroke2}`, fontFamily: tokens.fontFamilyMonospace, fontSize: tokens.fontSizeBase200 },
  prompt: { margin: `${tokens.spacingVerticalXS} 0`, padding: tokens.spacingHorizontalS, backgroundColor: tokens.colorNeutralBackground1, border: `1px solid ${tokens.colorNeutralStroke2}` },
  gates: { marginTop: 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: tokens.spacingHorizontalXS, "& > div": { padding: tokens.spacingHorizontalXS, border: `1px solid ${tokens.colorNeutralStroke2}`, backgroundColor: tokens.colorNeutralBackground1 }, "& dd": { marginInlineStart: 0, marginTop: tokens.spacingVerticalXS, fontFamily: tokens.fontFamilyMonospace, fontSize: tokens.fontSizeBase200 } },
  healthSummary: { margin: 0, display: "grid", gap: tokens.spacingVerticalXXS, "& > div": { display: "flex", justifyContent: "space-between", alignItems: "center", gap: tokens.spacingHorizontalXS }, "& dd": { margin: 0 } },
  copyState: { marginInlineStart: tokens.spacingHorizontalXS },
  footer: { display: "grid", gridTemplateColumns: "1fr 1fr", justifyItems: "start", padding: tokens.spacingHorizontalM, borderTop: `1px solid ${tokens.colorNeutralStroke2}`, "& > :last-child": { justifySelf: "end" } },
});

const href = (lesson: Lesson, view = lesson.view) => formatHash({ guide: lesson.id, source: sourceForLesson(lesson), view });
const viewLabel: Record<View, string> = { data: "Open graph", space: "Open Graph Space", editor: "Open projection editor", ontology: "Open ontology" };

/** Guided navigation uses the same selections as the normal graph and draft views. */
function useLessonTargets(lesson: Lesson) {
  const generation = useStore((s) => s.generation);
  const graph = useStore((s) => s.graphs.find((g) => g.id === lesson.graph));
  const loaded = useStore((s) => s.load.status);
  const draft = useStore((s) => s.editor.phase.t === "ready" ? s.editor.draft : "");
  const selectedLessonProjection = useRef(false);
  const source = useStore(s => s.sourceId);
  const available = loaded === "ready" && source === sourceForLesson(lesson) && runtime.ws?.info.id === (lesson.space ?? "azureTutorial");
  const graphExists = !!graph;

  useEffect(() => {
    if (!available || !graphExists) return;
    if (useStore.getState().selection?.graph !== lesson.graph) dispatch({ type: "select/element", selection: null });
    dispatch({ type: "ui/activeGraph", graph: lesson.graph });
  }, [available, graphExists, generation, lesson.graph]);

  useEffect(() => {
    if (!draft || !available || !lesson.projection || selectedLessonProjection.current) return;
    const projections = runtime.session?.catalog.projections().filter((p) => p.module === (lesson.module ?? "tutorial"));
    const next = projections?.find((p) => p.name === lesson.projection);
    if (!next) return;
    selectedLessonProjection.current = true;
    if (useStore.getState().editor.projection === next.id) return;
    dispatch({ type: "editor/projection", module: next.module, projection: next.id });
    dispatch({ type: "editor/releases", module: next.module });
  }, [available, draft, lesson.module, lesson.projection]);

  return { graph: available ? graph : undefined, loaded };
}

function Copy({ code, label }: { code: string; label: string }) {
  const s = useStyles();
  const [result, setResult] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setResult("Copied"); }
    catch { setResult("Clipboard unavailable"); }
  };
  return <><Button size="small" icon={<Copy16Regular />} onClick={() => void copy()} aria-label={`Copy ${label}`}>Copy</Button><Text as="span" size={200} className={s.copyState} role="status">{result}</Text></>;
}

function Code({ code, label }: { code: string; label: string }) {
  const s = useStyles();
  return <div className={s.codeGroup}><pre className={s.code} tabIndex={0} aria-label={label}><code>{code}</code></pre><Copy code={code} label={label} /></div>;
}

function Source({ file }: { file: string }) {
  const s = useStyles();
  const text = sources[file];
  return text ? <details className={s.details}><summary>{file}</summary><Code code={text} label={file} /></details> : null;
}

function Flow({ levels, label }: { levels: Step[][]; label: string }) {
  const s = useStyles();
  const theme = useStore((state) => state.theme);
  const palette = theme === "light" ? lightTheme.hue : darkTheme.hue;
  return <ol className={s.flow} aria-label={label}>
    {levels.map((level, i) => <li key={i} className={s.level}>
      {i > 0 && <span className={s.arrow} aria-hidden="true">↓</span>}
      <div className={s.nodes}>{level.map(([label, role]) => <Text key={label} size={200} className={s.node} style={theme === "contrast" ? undefined : { "--role": palette[role] } as CSSProperties}>{label}</Text>)}</div>
    </li>)}
  </ol>;
}

const modelParts = [
  { lesson: "adapter", title: "Adapters read facts", example: "Keep the Azure resource ID, metric value, and timestamp.", role: "input" },
  { lesson: "azure-health", title: "Identity finds the same object", example: "Use the Azure resource ID and the metric name in each graph.", role: "identity" },
  { lesson: "ontology", title: "You curate the ontology", example: "Define Group and the types that an InventoryContains edge can join.", role: "rule" },
  { lesson: "rollup", title: "Projections run the rules", example: "Match a Contains edge and copy the policy of the Group to its Cluster.", role: "projection" },
] as const;

function ModelParts() {
  const s = useStyles();
  const theme = useStore((state) => state.theme);
  const palette = theme === "light" ? lightTheme.hue : darkTheme.hue;
  return <section aria-label="Parts of the model">
    <Text weight="semibold">What makes the model</Text>
    <ul className={s.model}>
      {modelParts.map(({ lesson, title, example, role }) => <li key={lesson} className={s.modelPart} style={theme === "contrast" ? undefined : { "--role": palette[role] } as CSSProperties}>
        <Link href={href(lessonOf(lesson)!)}>{title}</Link>
        <Text block size={200}>{example}</Text>
      </li>)}
    </ul>
    <Text block size={200}>As inputs change, the engine reevaluates the rules and updates downstream graphs.</Text>
  </section>;
}

/** The fold of the starter projection: its policy columns as the step on its policy input gives them, and the state it starts in. */
function FoldRules() {
  const s = useStyles();
  const program = readGkql(signals);
  const fold = program.verbs.find((verb) => verb.verb === "fold");
  if (!fold) return null;
  const { source, columns } = foldPolicy(program, fold);
  const show = (fold.fold as { show?: string }).show ?? "";
  const start = (fold.fold as { state?: Record<string, { start?: { lit?: unknown } }> }).state?.[show]?.start?.lit;
  return <>
    <Text size={200}>Starter fold {fold.id} · one-minute CPU windows, {show} starts {String(start)}, policy from {source?.id}</Text>
    <dl className={s.gates} aria-label="CPU fold policy in the starter projection">
      {columns.map(({ name, lit }) => <div key={name}><dt>{name}</dt><dd>{lit ? JSON.stringify(lit.value) : "computed"}</dd></div>)}
    </dl>
  </>;
}

function CpuReplay({ model }: { model: string }) {
  const s = useStyles();
  const revision = useRevision("signals");
  const healthRevision = useRevision(model);
  const time = useStore((state) => state.time.now);
  const example = useMemo(() => {
    if (!revision) return undefined;
    const times = revision.ws.patchTimes("signals").times;
    const stateBySignal = new Map<string, { healthy?: number; degraded?: number }>();
    for (const [i, patch] of revision.history.patches.entries()) {
      const at = times[i];
      if (at === undefined) continue;
      for (const edit of patch.edits) {
        if (edit.kind !== "entity" || !edit.after) continue;
        const role = stateRole("signals", edit.after);
        const previous = stateBySignal.get(edit.id) ?? {};
        if (role === "ok") {
          if (previous.healthy !== undefined && previous.degraded !== undefined)
            return { id: edit.id, healthy: previous.healthy, degraded: previous.degraded, recovered: at };
          previous.healthy = at;
        }
        if (role === "warning" && previous.degraded === undefined) previous.degraded = at;
        stateBySignal.set(edit.id, previous);
      }
    }
    return undefined;
  }, [revision]);
  if (!example) return <Text block size={200}>Replay checkpoints appear when all three CPU states are available.</Text>;
  const nodes = [...(healthRevision?.graph.entities() ?? [])];
  const find = (role: string, scope: string) => nodes.find((node) => textProperty(node, "role") === role && textProperty(node, "scope") === scope);
  const states = [
    ["Measured API CPU", "signals", revision?.graph.entity(example.id)],
    ["Deploy to AKS", model, find("Flow", "deploy")],
    ["Workload", model, find("Workload", "tutorial")],
  ] as const;
  const checkpoints = [
    ["CPU healthy", example.healthy, "success"],
    ["CPU degraded", example.degraded, "warning"],
    ["CPU recovered", example.recovered, "success"],
  ] as const;
  return <section aria-label="Compare replay checkpoints" className={s.codeGroup}>
    <Text weight="semibold">Replay measured API CPU</Text>
    <div className={s.buttons}>
      {checkpoints.map(([label, at, color]) => <Button key={label} size="small" aria-pressed={time === at} onClick={() => {
        dispatch({ type: "time/seek", t: at });
        const deploy = [...(runtime.ws?.history(model)?.graph.entities() ?? [])]
          .find((node) => textProperty(node, "scope") === "deploy" && textProperty(node, "role") === "Flow");
        if (deploy) inspectElement(model, deploy.id, "entity");
      }}><Badge color={color} appearance="tint">{label}</Badge></Button>)}
    </div>
    <dl className={s.healthSummary} aria-label="States at this checkpoint">
      {states.map(([label, graph, node]) => {
        const state = node && textProperty(node, "state");
        return state && <div key={label}><dt><Text size={200}>{label}</Text></dt><dd>
          <Badge appearance="tint" color={ROLE_BADGE[stateRole(graph, node)]}>{state}</Badge>
        </dd></div>;
      })}
    </dl>
    <Text block size={200}>A flow can stay Unknown after CPU recovers if another required check has no data.</Text>
    <div className={s.buttons}>
      <Button size="small" onClick={() => inspectElement("signals", example.id, "entity")}>Inspect CPU state</Button>
      <Button size="small" onClick={() => inspectElement("master", example.id, "entity")}>Inspect Azure readings</Button>
      <Button as="a" size="small" href={href(lessonOf("document")!)}>Open report at this time</Button>
    </div>
  </section>;
}

function inspectEdge(graph: string, id: string) {
  inspectElement(graph, id, "relationship");
}

function inspectElement(graph: string, id: string, kind: "entity" | "relationship") {
  dispatch({ type: "ui/view", view: "data" });
  dispatch({ type: "ui/activeGraph", graph });
  dispatch({ type: "select/element", selection: { graph, kind, id } });
}

function SubmissionEvidence({ graph }: { graph: string }) {
  const s = useStyles();
  const revision = useRevision(graph);
  if (!revision) return null;
  if (graph === "flows") {
    const handoffs = [...revision.graph.relationships()].filter(edge => edge.type.split(".").at(-1) === "Handoff");
    return <div className={s.buttons}>{handoffs.map(edge => {
      const from = revision.graph.entity(edge.source), to = revision.graph.entity(edge.target);
      return from && to && <Button key={edge.id} size="small" onClick={() => inspectEdge(graph, edge.id)}>
        {textProperty(from, "operation") ?? from.id} → {textProperty(to, "operation") ?? to.id}
      </Button>;
    })}</div>;
  }
  const nodes = [...revision.graph.entities()];
  const findings = nodes.filter(n => n.type.split(".").at(-1) === "Finding" && field(n, "item") === "submit-42");
  if (graph === "conflicts") {
    const conflict = findings.find(n => field(n, "role") === "receiver");
    return conflict ? <Button size="small" onClick={() => inspectElement(graph, conflict.id, "entity")}>Inspect receiver conflict</Button>
      : <div><Text block size={200}>This revision has no receiver conflict.</Text><Link href={href(lessonOf("inspect-coverage")!)}>Check the receiver in coverage</Link></div>;
  }
  const scope = nodes.find(n => n.type.split(".").at(-1) === "Scope" && field(n, "role") === "receiver");
  return <div className={s.buttons}>
    {scope && <Button size="small" onClick={() => inspectElement(graph, scope.id, "entity")}>
      Receiver scope · {field(scope, "eligible")} eligible · {field(scope, "availability")}
    </Button>}
    {findings.map(n => <Button key={n.id} size="small" onClick={() => inspectElement(graph, n.id, "entity")}>
      {field(n, "direction") === "observation" ? "Observed" : "Declared"} {field(n, "role")} · {field(n, "status")}
    </Button>)}
  </div>;
}

function PolicyTrace() {
  const s = useStyles();
  const tree = useRevision("tree");
  const policy = useRevision("policy");
  const path = useMemo(() => {
    if (!tree || !policy) return undefined;
    for (const edge of tree.graph.relationships()) {
      if (edge.type.split(".").at(-1) !== "Contains") continue;
      const parent = tree.graph.entity(edge.source);
      const child = policy.graph.entity(edge.target);
      if (parent?.props.policy && child?.props.policy) return { parent, child };
    }
    return undefined;
  }, [tree, policy]);
  if (!path) return null;
  return <div className={s.buttons}>
    <Button size="small" onClick={() => inspectElement("tree", path.parent.id, "entity")}>Group policy · {valueText(path.parent.props.policy)}</Button>
    <Button size="small" onClick={() => inspectElement("policy", path.child.id, "entity")}>Cluster policy · {valueText(path.child.props.policy)}</Button>
  </div>;
}

const textProperty = (node: Entity, property: string) => {
  const value = node.props[property] ?? Object.entries(node.props).find(([name]) => name.endsWith("." + property))?.[1];
  return value?.kind === "text" ? value.value : undefined;
};
/** The role the graph's presentation metadata gives a node's state: state words are data of the model, never of the canvas. */
const stateRole = (graph: string, node: Entity): Role => {
  const hint = runtime.ws?.graphInfo(graph)?.presentation?.find((h) => (h.property === "state" || h.property.endsWith(".state")) && node.props[h.property]);
  return (hint && colorValueOf({ property: hint.property, hint }, node.props)?.role) ?? "neutral";
};
const ROLE_BADGE: Record<Role, "success" | "warning" | "danger" | "informative"> = { ok: "success", warning: "warning", danger: "danger", unknown: "informative", neutral: "informative" };

function HealthEvidence() {
  const s = useStyles();
  return <details className={s.details}><summary>Read the health model</summary>
    <Text block size={200}>A check has its own state. A flow inherits the worst state from the checks it requires.</Text>
    <Text block size={200}>Solid lines join the workload to its flows. Dashed lines lead from each flow to the checks it needs.</Text>
    <Text block size={200}>In Graph, choose Show evidence to see the CPU signal behind the check.</Text>
    <Text block size={200}>Unknown means evidence is missing. A measured zero is evidence.</Text>
    <Text block size={200}>API CPU capacity does not show that a request succeeds. Request success needs a request check.</Text>
  </details>;
}

export function TutorialPanel({ lesson }: { lesson: Lesson }) {
  const s = useStyles();
  const heading = useRef<HTMLHeadingElement>(null);
  const view = useStore((state) => state.view);
  const { graph, loaded } = useLessonTargets(lesson);
  const replayReady = lesson.id === "start" && Boolean(graph?.nodes);
  const chapters = LESSONS.filter(item => item.space === lesson.space);
  const index = chapters.indexOf(lesson);
  const previous = chapters[index - 1], next = chapters[index + 1];
  const examples = [
    { space: undefined, name: "Azure and Kubernetes" },
    { space: "flowReview", name: "Submission review" }, { space: "kiln", name: "Kiln health policy" },
  ];
  const localExercise = lesson.space === "flowReview" || lesson.space === "kiln";
  const startup = localExercise && !graph ? chapters[0].commands?.[0] : undefined;
  const commands = startup && !lesson.commands?.includes(startup) ? [startup, ...(lesson.commands ?? [])] : lesson.commands;
  useEffect(() => { heading.current?.focus(); }, []);
  const go = (id: string) => { const target = lessonOf(id); if (target) location.hash = href(target); };
  const close = () => {
    dispatch({ type: "ui/guide", lesson: null });
    requestAnimationFrame(() => document.getElementById("open-developer-guide")?.focus());
  };

  return <aside className={s.panel} aria-label="Developer guide">
    <div className={s.header}>
      <Field label="Developer guide"><Select className={s.picker} value={lesson.id} onChange={(_, data) => go(data.value)}>
        {examples.map(group => <optgroup key={group.name} label={group.name}>
          {LESSONS.filter(item => item.space === group.space).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </optgroup>)}
      </Select></Field>
      <Button appearance="subtle" icon={<Dismiss16Regular />} aria-label="Close developer guide" onClick={close} />
    </div>
    <div className={s.body}>
      <h2 ref={heading} tabIndex={-1} className={s.title}>{lesson.title}</h2>
      <Text as="p" className={s.goal}><strong>Goal</strong> {lesson.goal}</Text>
      {replayReady ? <Button as="a" appearance="primary" size="small" href={href(next)}>{next.title}</Button> : <Text>{lesson.action}</Text>}
      {lesson.space === "flowReview" && graph && <SubmissionEvidence graph={lesson.graph} />}
      {lesson.id === "rollup" && graph && <PolicyTrace />}
      {lesson.id === "azure-health" && graph && <><CpuReplay model={lesson.graph} /><HealthEvidence /></>}
      {lesson.companionFlow ? <div className={s.flowPair}><Flow levels={lesson.flow} label={lesson.flowLabel ?? "Data flow"} /><Flow levels={lesson.companionFlow.levels} label={lesson.companionFlow.label} /></div> : <Flow levels={lesson.flow} label={lesson.flowLabel ?? "Data flow"} />}
      {lesson.id === "start" && <ModelParts />}
      {lesson.id === "azure-health" && <FoldRules />}
      <Text block size={200}><strong>Check</strong> {lesson.check}</Text>
      {graph ? <Text size={200}><strong>{replayReady ? "Replay ready" : graph.id}</strong> · {graph.nodes.toLocaleString()} nodes · {graph.edges.toLocaleString()} links</Text>
        : <Text size={200}>{loaded === "loading" ? "Connecting to the engine…" : startup ? "Start this replay from the repository root." : lesson.id === "start" ? "Waiting for the tutorial engine." : <Link href={href(chapters[0])}>{chapters[0].title}</Link>}</Text>}
      <div className={s.buttons}>
        {loaded === "error" && <Button size="small" onClick={() => dispatch({ type: "source/opening", id: sourceForLesson(lesson) })}>Retry connection</Button>}
        {view !== lesson.view && <Button as="a" size="small" href={href(lesson)}>{viewLabel[lesson.view]}</Button>}
        {lesson.projection && view !== "editor" && lesson.view !== "editor" && <Button as="a" size="small" href={href(lesson, "editor")}>Open projection editor</Button>}
        {view !== "data" && lesson.view !== "data" && <Button as="a" size="small" href={href(lesson, "data")}>Open graph</Button>}
      </div>
      {commands?.map(({ label, code }) => <details key={label} className={s.details} open={label === startup?.label || (lesson.id === "start" && !replayReady) || undefined}><summary>{label}</summary><Code label={label} code={code} /></details>)}
      {lesson.files?.map((file) => <Source key={file} file={file} />)}
      <details className={s.details}><summary>Ask your AI assistant</summary><p className={s.prompt}>{lesson.prompt}</p><Copy label="AI prompt" code={lesson.prompt} /></details>
    </div>
    <nav className={s.footer} aria-label="Lessons">
      {previous ? <Button as="a" size="small" appearance="subtle" href={href(previous)} icon={<ArrowLeft16Regular />}>Back</Button> : <span />}
      {next ? <Button as="a" size="small" href={href(next)} icon={<ArrowRight16Regular />} iconPosition="after">Next</Button> : <span />}
    </nav>
  </aside>;
}
