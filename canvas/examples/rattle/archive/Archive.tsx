import { Button, Field, FluentProvider, Input, Select, Spinner, Textarea } from "@fluentui/react-components";
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Code2, FileText, GraduationCap, LibraryBig, ListTree, Pause, Play, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createTabster } from "tabster";
import { printGkql } from "../../../src/editor/gkql";
import { EditorService, parseSchemas, type OperatorSchema, type Preview } from "../../../src/editor/service";
import type { EngineDiagnostic } from "../../../src/source/types";
import { THEMES, colorScheme } from "../../../src/ui/theme";
import GkqlEditor from "../../../src/ui/editor/GkqlEditor";
import Scene from "./Scene";
import { Lesson } from "./Lesson";
import type { RecordRow } from "./scenes/stage";
import Model from "./Model";
import Result, { type ResultGraph } from "./Result";
import "./archive.css";

type Visit = "tutorial" | "before" | "after" | "later";
type Selection = { visit: Visit; number: number; example: boolean };
type Files = Record<string, string>;
type Question = {
  id: string; missing?:[string,number][]; selection: Selection; locked: boolean; titles: string[]; solved: number[]; files: Files;
  title: string; sender?: string; letter: string; requirements?: string[]; steps?: string[]; prediction?: string;
  ports: Record<string, string[]>; sources: Record<string, Files>; types: Record<string, Files>;
  links?: Record<string, [string, string, Files?]>; domains?: {name:string; type:string}[];
  cuts: { time: string; records: RecordRow[] }[]; records: RecordRow[][];
  proof?: { question: string; debug: boolean; choices?: string[]; publish: boolean };
};
type Receipt = { key?: string; source?: string; index?: number };
type Evidence = Receipt & { operation?: string; amount?: string; reason?: string; conclusion?: string };
type View = { graphs: ResultGraph[]; scope: Preview["scope"]; schemas: Record<string, OperatorSchema[]>; diagnostics: EngineDiagnostic[] };
type Verdict = {
  failure?: { graph: string; index: number; issue: string }; unseen?: boolean; readyToPublish?: boolean;
  passed?: boolean; debrief?: string; steps?: string[]; comparison?: {graph:string; edits: unknown[]}[];
  receipt?: {release:string; graphs:string[]; catalogRevision:string};
};

const visits: Record<Visit, string> = { tutorial: "Town archive", before: "Before the lessons", after: "Independent problems", later: "Later visit" };
const stages = ["compare", "publish", "restart", "restore"] as const;
const labels = ["Compare with published graphs", "Publish here", "Restart and verify", "Restore previous version"];
const tab = crypto.randomUUID();
const port = new EditorService("/archive");
const clock = (time: string) => time.slice(11, 16);
const fieldNames = (fields: Files) => Object.entries(fields).map(([name, type]) =>
  name + " " + (typeof type === "string" ? type : JSON.stringify(type))).join(", ");

async function request<T>(body: object): Promise<T> {
  const response = await fetch("/archive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, tab }) });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Start the archive with npm --prefix canvas run rattle.");
  const value = await response.json();
  if (!response.ok) throw Object.assign(new Error(value.error), { diagnostics: value.diagnostics });
  return value;
}

function Instructions({ question, verdict }: { question: Question; verdict?: Verdict }) {
  const [step, show] = useState(0);
  const [prediction, predict] = useState("");
  const steps = question.steps ?? verdict?.steps;
  return <section className="letter" aria-label="Case question">
    {question.sender && <span className="author"><FileText size={16}/>From {question.sender}</span>}
    <h1>{question.title}</h1>
    <p>{question.letter}</p>
    {steps && <div className="walk">
      <div className="line">
        <strong>{verdict?.passed && !question.steps ? "Review" : "Step"} {step + 1} of {steps.length}</strong>
        <Button size="small" aria-label="Previous instruction" icon={<ArrowLeft size={15}/>} disabled={!step} onClick={() => show(step - 1)}/>
        <Button size="small" iconPosition="after" icon={<ArrowRight size={15}/>} disabled={step === steps.length - 1} onClick={() => show(step + 1)}>Next instruction</Button>
      </div>
      <p aria-live="polite">{steps[step]}</p>
    </div>}
    {question.prediction && <details><summary>Make a prediction</summary>
      <Field label={question.prediction}><Textarea value={prediction} onChange={(_, d) => predict(d.value)} /></Field>
    </details>}
    {question.requirements && <details open={!question.selection.example && !question.missing}><summary>Output requirements</summary>
      <ul>{question.requirements.map(item => <li key={item}>{item}</li>)}</ul>
    </details>}
    <details><summary>Inputs, types and keys</summary>
      <p>The module is <code>rattle</code>. Each input has the name of its source or graph. Use a Text tag as the key. The identity domain is the type name in lower case unless the task gives a different name.</p>
      {Object.entries(question.ports).map(([name, inputs]) => <p key={name}><code>{name}</code> reads <code>{inputs.join(", ")}</code>.</p>)}
      {Object.entries(question.sources).map(([name, fields]) => <p key={name}><code>rattle.{name}</code> has {fieldNames(fields)}.</p>)}
      {Object.entries(question.types).map(([name, fields]) => <p key={name}><code>{name}</code> has {fieldNames({tag:"Text", ...fields})}.</p>)}
      {Object.entries(question.links ?? {}).map(([name, [from, to, props]]) => <p key={name}><code>{name}</code> goes from {from} to {to}{props && " with " + fieldNames(props)}.</p>)}
      {question.domains?.map(domain => <p key={domain.name}>{domain.name} also identifies {domain.type} by tag.</p>)}
    </details>
  </section>;
}

function Records({ question, index, receipt, select }: {
  question: Question; index: number; receipt: Receipt; select: (row: Receipt) => void;
}) {
  const [active, setActive] = useState(receipt.index !== undefined && receipt.index < index);
  const [filter, filterRecords] = useState("");
  const cut = question.cuts[index];
  const rows = (active ? question.records[index] : cut.records)
    .filter(r => JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()));
  return <section className="records" aria-label="Source records">
    <div className="line">
      <h2>Source records</h2><span>Revision {index+1} of {question.cuts.length}</span>
      <Select size="small" aria-label="Record list" value={active ? "active" : "changes"} onChange={(_, d) => setActive(d.value === "active")}>
        <option value="changes">Changes at {clock(cut.time)}</option><option value="active">Active records</option>
      </Select>
      <Input size="small" aria-label="Find a record" placeholder="Find a record" type="search" value={filter} onChange={(_, d) => filterRecords(d.value)} />
    </div>
    <div className="record-list">
      {!rows.length && <p>{filter ? "No record matches. Change the search text." : "No new record. The clock advanced."}</p>}
      {rows.map(row => {
        const previous = question.records[index - 1]?.find(r => r.key === row.key && r.source === row.source);
        const action = active ? "" : !row.values ? "Withdrawal" : !previous ? "New" : JSON.stringify(previous.values) === JSON.stringify(row.values) ? "Repeat" : "Correction";
        const values = row.values ?? previous?.values ?? {};
        return <button type="button" key={row.source + row.key} className="record"
          aria-pressed={receipt.key === row.key && receipt.source === row.source && (active ? row.received === question.cuts[receipt.index!]?.time : receipt.index === index)}
          onClick={() => select({ index: row.received ? question.cuts.findIndex(c => c.time === row.received) : index, key: row.key, source: row.source })}>
          <span>{row.received ? clock(row.received) : action}</span><code>{row.source} / {row.key}</code>
          <span>{Object.entries(values).map(([field, value]) => field + " " + (value === "" ? '""' : value)).join(", ")}</span>
        </button>;
      })}
    </div>
  </section>;
}

const chapters = ["Identify the shipment", "Compare the passenger lists", "Reconstruct the warning", "Explain the decision"];
const sections = [0, 6, 10, 14, 17];

function Course({ question, navigate, close, completed }: {
  question:Question; navigate:(selection:Selection)=>void; close:()=>void; completed: number[];
}) {
  const { visit, number } = question.selection;
  const tutorial = visit === "tutorial";
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="course" ref={dialog} onCancel={close} aria-label="Course">
    <div className="line"><h2>{tutorial ? "Your learning path" : visits[visit]}</h2>
      <button type="button" aria-label="Close course" onClick={close}><X/></button>
    </div>
    {!question.locked && <Field label="Activity">
      <Select value={visit} onChange={(_, d) => navigate({visit:d.value as Visit, number:0, example:d.value === "tutorial"})}>
        {Object.entries(visits).map(([name, title]) => <option value={name} key={name}>{title}</option>)}
      </Select>
    </Field>}
    {(tutorial ? chapters : [visits[visit]]).map((name, i) => <section key={i}>
      <h3>{tutorial && "Unit " + (i + 1) + ". "}{name}</h3>
      {question.titles.map((title, j) => {
        if (tutorial && (j < sections[i] || j >= sections[i+1])) return null;
        const solved = completed.includes(j);
        return <button type="button" className="course-step" key={j} aria-current={j === number ? "step" : undefined}
          onClick={() => navigate({visit, number:j, example:tutorial && j < 14 && !solved})}>
          <span className={solved ? "solved" : ""}>{solved ? <Check/> : tutorial ? j : j + 1}</span>
          <span>{title}<small>{solved ? "Complete" : j === number ? "In progress" : tutorial && j < 14 ? "Learn and practice" : "Practice"}</small></span>
          <ChevronRight/>
        </button>;
      })}
    </section>)}
  </dialog>;
}

function Exercise({ question, navigate }: { question: Question; navigate: (selection: Selection) => void }) {
  const { id, selection, files, cuts, proof } = question;
  const { number, example, visit } = selection;
  const tutorial = visit === "tutorial";
  const key = "rattle.course." + visit + "." + number + "." + example;
  const [draft, write] = useState<Files>(() => {
    try { return { ...files, ...JSON.parse(sessionStorage.getItem(key) ?? "{}") }; } catch { return files; }
  });
  const [file, open] = useState(example ? Object.keys(question.ports).at(-1)! : files.model !== undefined ? "model" : Object.keys(files)[0]);
  const [graph, selectGraph] = useState(Object.keys(question.ports).at(-1)!);
  const [index, seek] = useState(0);
  const [selected, save] = useState<{draft:Files; index:number; view:View}>();
  const [pinned, pin] = useState<typeof selected>();
  const [version, reset] = useState(0);
  const [busy, work] = useState("");
  const [message, show] = useState("");
  const [diagnostics, report] = useState<EngineDiagnostic[]>([]);
  const [verdict, setVerdict] = useState<Verdict>();
  const [evidence, setEvidence] = useState<Evidence>({});
  const [receipt, selectReceipt] = useState<Receipt>({});
  const [stage, setStage] = useState(0);
  const [editing, expand] = useState(!tutorial);
  const [course, menu] = useState(false);
  const [paused, pause] = useState(matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [playing, play] = useState(false);
  const [panel, see] = useState<"task" | "records" | "result">("task");
  const [item, pick] = useState("");
  const [choice, chose] = useState(false);
  const [help, noteHint] = useState(false);
  const [restore, confirmReset] = useState(false);
  const [fast, runNow] = useState(false);
  const [theme, chooseTheme] = useState<keyof typeof THEMES>(() => {
    let saved;
    try { saved = sessionStorage.getItem("rattle.theme"); } catch {}
    return saved === "light" || saved === "dark" || saved === "contrast" ? saved : matchMedia("(prefers-contrast: more)").matches ? "contrast" : "light";
  });
  const feedback = useRef<HTMLDivElement>(null);
  const checkingAnswer = useRef(false);
  const prompt = useRef<HTMLElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const latest = useRef(0);
  const pendingPreview = useRef<number>(0);
  const current = selected?.index === index && selected.draft === draft;
  const answer = verdict?.passed;
  const publication = stage === 1 && busy === labels[1] || stage > 1 && stage < 4;
  const send = (action:string) => ({ id, index, action, draft, evidence });
  useEffect(() => {
    workspace.current?.focus({preventScroll:true});
    const close = (event:PageTransitionEvent) => {
      if (!event.persisted) navigator.sendBeacon("/archive", new Blob([JSON.stringify({ id, tab, action:"close" })], { type:"application/json" }));
    };
    window.addEventListener("pagehide", close);
    return () => window.removeEventListener("pagehide", close);
  }, [id]);

  function update(next:Evidence) {
    if (publication) return;
    if (proof && JSON.stringify(next) !== JSON.stringify(evidence)) {
      if (busy && busy !== "Checking the draft") { latest.current++; work(""); }
      setVerdict(undefined);
      setStage(0);
      show("");
    }
    setEvidence(next);
  }
  function edit(name: string, value: string) {
    if (publication) return;
    checkingAnswer.current = false;
    if (draft[name] === value) { setVerdict(undefined); show(""); return; }
    const next = { ...draft, [name]: value };
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch {}
    latest.current++;
    setVerdict(undefined);
    setStage(0);
    write(next);
    show("");
    report([]);
  }
  async function preview() {
    window.clearTimeout(pendingPreview.current);
    const revision = ++latest.current;
    work("Checking the draft");
    try {
      const view = await request<View>(send("preview"));
      if (revision === latest.current) {
        save({ draft, index, view });
        report(view.diagnostics);
        show("");
      }
      return null;
    } catch (error) {
      const failure = error as Error & {diagnostics?:EngineDiagnostic[]};
      if (revision === latest.current) { show(failure.message); report(failure.diagnostics ?? []); }
      return failure.message;
    } finally { if (revision === latest.current) work(""); }
  }
  useEffect(() => {
    if (publication || question.missing) return;
    if (draft.model === "") { work(""); return; }
    pendingPreview.current = window.setTimeout(() => void preview(), !fast && selected?.index === index ? 340 : 0);
    return () => { window.clearTimeout(pendingPreview.current); latest.current++; };
  }, [draft, index]);
  async function check(action = "check") {
    window.clearTimeout(pendingPreview.current);
    play(false);
    checkingAnswer.current = true;
    const revision = ++latest.current;
    work(action === "check" ? "Checking all revisions" : labels[stage]);
    show("");
    try {
      if (!current && action === "check") {
        const view = await request<View>(send("preview"));
        if (revision !== latest.current) return;
        save({ draft, index, view });
      }
      const result = await request<Verdict>(send(action));
      if (revision !== latest.current) return;
      setVerdict(result);
      if (action !== "check") setStage(stage + 1);
      if (result.failure) {
        seek(result.failure.index);
        selectGraph(result.failure.graph);
        if (editing && !example) see("result");
      }
      if (action === "restore") pin(undefined);
    } catch (error) { if (revision === latest.current) show((error as Error).message); }
    finally { if (revision === latest.current) work(""); }
  }
  const changeFile = (name: string) => { open(name); if (name !== "model") selectGraph(name); };
  const next = () => navigate(example ? { ...selection, example: false } :
    { visit, number: number + 1, example: tutorial && number + 1 < 14 });
  const source = draft[file];
  const fresh = !source?.trim();
  const graphNames = Object.keys(question.ports);
  const shown = selected?.view.graphs ?? [];
  const selectTime = (n:number) => { if (index !== n) { play(false); latest.current++; seek(n); show(""); } };
  const block = !!busy && busy !== "Checking the draft" || publication;
  const showResult = answer || verdict?.readyToPublish || !!verdict?.receipt || !!verdict?.comparison;
  const destination = verdict?.failure;
  const chapter = Math.max(0, sections.findLastIndex(start => number >= start));
  const error = message || destination?.issue || (verdict?.unseen ? "The rule failed when the records changed. Check which values can change." : "");
  const tutorialFile = graphNames.at(-1)!;
  const completed = [...new Set([...question.solved, ...answer && !example ? [number] : []])];
  const selectedRecord = question.records[index].find(r => r.key === receipt.key && r.source === receipt.source);
  const effects = selectedRecord && current ? shown.flatMap(result =>
    (result.lineage ?? []).filter(origin => origin.records.some(record => record.source === selectedRecord.source &&
      record.key === selectedRecord.key && record.version === cuts[receipt.index!]?.time)).map(origin => ({
      graph:result.id, id:origin.element, type:result.entities.find(e => e.id === origin.element)?.type ??
        result.relationships.find(r => r.id === origin.element)?.type,
    }))) : [];
  const sceneIndex = selected?.index ?? index;
  const moment = useMemo(() => ({
    number, example, index:sceneIndex, time:cuts[sceneIndex].time, records:question.records[sceneIndex], changes:cuts[sceneIndex].records,
    graphs:selected?.view.graphs ?? [], graph, selected:item,
  }), [number, example, sceneIndex, cuts, question, selected, graph, item]);
  const openEditor = (value:boolean) => {
    expand(value);
    runNow(false);
    see("task");
    confirmReset(false);
  };
  const inspect = (source: string, key: string) => {
    const received = question.records[index].find(r => r.source === source && r.key === key)?.received;
    selectReceipt({ index: received ? cuts.findIndex(cut => cut.time === received) : index, key, source });
    if (!(number === 0 && example)) see("records");
  };
  useEffect(() => {
    if (!playing || busy || (!current && !question.missing)) return;
    if (index === cuts.length - 1) { play(false); return; }
    const timer = window.setTimeout(() => seek(index + 1), 3500);
    return () => window.clearTimeout(timer);
  }, [index, playing, busy, current, cuts.length]);
  useEffect(() => {
    if (busy || !checkingAnswer.current || (!error && !verdict)) return;
    checkingAnswer.current = false;
    if (error || answer) {
      feedback.current?.focus({preventScroll:true});
      feedback.current?.scrollIntoView({block:"nearest"});
    }
  }, [error, verdict, busy, answer]);
  useEffect(() => { if (prompt.current) prompt.current.scrollTop = 0; }, [panel, editing]);
  const lesson = tutorial && example && !editing;
  const publicationReady = showResult && !answer;
  const last = !example && number === question.titles.length - 1;
  const nextAction = question.missing ? "Open case " + question.missing[0][1] : answer ? last ? "View results" : example ? "Try it yourself" : "Next case" :
    publicationReady ? labels[stage] : !example && !editing ? "Write your rule" : "Check";
  const buttons = <nav className="tabs" aria-label="Explore">
    <button type="button" aria-pressed={panel === "task"} onClick={() => see("task")}><BookOpen/>{example ? "Lesson" : "Question"}</button>
    <button type="button" aria-pressed={panel === "records"} onClick={() => see("records")}><FileText/>Records</button>
    <button type="button" aria-pressed={panel === "result"} onClick={() => see("result")}><ListTree/>Result</button>
  </nav>;
  const timeline = <section className="timeline" aria-label="Recorded changes">
    <button type="button" title={playing ? "Pause changes" : "Play changes"} aria-label={playing ? "Pause changes" : "Play changes"}
      disabled={block || (!current && !question.missing)} onClick={() => { if (index === cuts.length - 1) seek(0); play(!playing); pause(false); }}>
      {playing ? <Pause/> : <Play/>}
    </button>
    <button type="button" aria-label="Previous revision" disabled={block || index === 0} onClick={() => selectTime(index - 1)}><ChevronLeft/></button>
    <div className="rail">
      <input type="range" name="recorded-time" aria-label="Recorded time" aria-valuetext={clock(cuts[index].time)}
        min={0} max={cuts.length - 1} value={index} disabled={block}
        onChange={event => selectTime(Number(event.target.value))}/>
    </div>
    <button type="button" aria-label="Next revision" disabled={block || index === cuts.length - 1} onClick={() => selectTime(index + 1)}><ChevronRight/></button>
    <select aria-label="Time" value={index} disabled={block} onChange={event => selectTime(Number(event.target.value))}>
      {cuts.map((cut, i) => <option value={i} key={cut.time}>{clock(cut.time)}</option>)}
    </select>
  </section>;
  const task = <aside className="exercise-pane" ref={prompt} aria-label="Investigation">
    {buttons}
    <div className="exercise-content">
      {lesson && <div hidden={panel !== "task"}>
        {question.sender && <span className="author"><FileText size={16}/>From {question.sender}</span>}
        <Lesson number={number} source={draft[tutorialFile]} passed={!!answer} record={selectedRecord} open={() => openEditor(true)}
          onHint={() => noteHint(true)}
          change={value => { chose(true); runNow(true); edit(tutorialFile, value); }}/></div>}
      {!lesson && <div hidden={panel !== "task"}><Instructions question={question} verdict={verdict}/></div>}
      {panel === "task" && question.missing && <div className="prerequisites">
        <p>You can explore the scene now. The result needs your rules from these cases.</p>
        {question.missing.map(([name, previous]) => <button className="link" type="button" key={name}
          onClick={() => navigate({ visit, number:previous, example:previous < 14 })}>Case {previous}. {question.titles[previous]}</button>)}
      </div>}
      {panel === "task" && proof && <section className="proof" aria-label="Your evidence">
        <h2>Your evidence</h2>
        <p>{proof.question}</p>
        <button type="button" disabled={publication} className="link" onClick={() => see("records")}>{evidence.key ?
          evidence.source + " / " + evidence.key + " at " + clock(cuts[evidence.index!].time) : "Select a source record"}</button>
        {proof.debug && <div className="line">
          <Field label="First incorrect operation"><Input value={evidence.operation ?? ""} onChange={(_, d) => update({ ...evidence, operation:d.value })}/></Field>
          <Field label="Incorrect amount"><Input value={evidence.amount ?? ""} onChange={(_, d) => update({ ...evidence, amount:d.value })}/></Field>
        </div>}
        {proof.choices && <>
          <Field label="Conclusion"><Select disabled={publication} value={evidence.conclusion ?? ""} onChange={(_, d) => update({ ...evidence, conclusion:d.value })}>
            <option value="">Select a conclusion</option><option>Yes</option><option>No</option><option>Unknown</option></Select></Field>
          <Field label="Which record would settle the question?"><Select disabled={publication} value={evidence.reason ?? ""} onChange={(_, d) => update({ ...evidence, reason:d.value })}>
            <option value="">Select a record</option>{proof.choices.map(choice => <option key={choice}>{choice}</option>)}
          </Select></Field>
        </>}
      </section>}
      {panel === "records" && <>
        <Records question={question} index={index} receipt={receipt} select={selectReceipt}/>
        {receipt.key && proof && <div className="line">
          <span>{receipt.key} at {clock(cuts[receipt.index!].time)}</span>
          <button type="button" className="link" disabled={publication} onClick={() => {
            update({ ...evidence, ...receipt });
            see("task");
          }}>Use this record</button>
        </div>}
        {effects.map(effect => <button type="button" className="link" key={effect.id + effect.graph} onClick={() => {
          pick(effect.id); selectGraph(effect.graph); see("result");
        }}>Show {effect.type} in {effect.graph}</button>)}
      </>}
      {panel === "result" && <section className="archive-scene" aria-label="Graph result">
        <div className="line">
          <h2>{current ? "Result" : selected ? "Last valid result" : "Result"}</h2>
          <Select aria-label="Result graph" value={graph} onChange={(_, d) => { pick(""); selectGraph(d.value); }}>
            {graphNames.map(name => <option key={name} value={name}>{name}</option>)}
          </Select>
          {selected && <strong>{clock(cuts[selected.index].time)}</strong>}
        </div>
        <button type="button" className="link" disabled={!current && !pinned} onClick={() => pin(pinned ? undefined : selected)}>
          {pinned ? "Stop comparison with " + clock(cuts[pinned.index].time) : "Keep for comparison"}</button>
        {selected ? <Result graphs={shown} graph={graph} selectGraph={selectGraph} previous={pinned?.view.graphs.find(g => g.id === graph)}
          selection={item} select={pick} record={(source, key, version) => {
            const received = cuts.findIndex(cut => cut.time === version);
            if (received >= 0) selectTime(received);
            selectReceipt({ index:received < 0 ? index : received, source, key });
            see("records");
          }}/> : <p>{busy ? "Sattle is reading the records." : "Write a rule to see its graph."}</p>}
      </section>}
      {publicationReady && <div className="publication">
        <strong>{stage === 0 ? "Your graphs match at every time." : "Check the release"}</strong>
        {verdict?.comparison?.map(g => <details key={g.graph}><summary>{g.graph} has {g.edits.length} changes.</summary>
          <pre>{JSON.stringify(g.edits, null, 2)}</pre></details>)}
        {verdict?.receipt && <p>{stage === 2 ? "Sattle published the graphs." : "Sattle checked each graph after the restart."} Release {verdict.receipt.release}</p>}
      </div>}
    </div>
  </aside>;
  const editor = <section className="draft" aria-label="Projection editor">
    <div className="documents">
      {Object.keys(files).map(name => <Button size="small" disabled={block} key={name} aria-pressed={file === name}
        onClick={() => changeFile(name)}>{name === "model" ? "Model" : name}</Button>)}
      {file !== "model" && fresh && <Button size="small" onClick={() => {
        edit(file, printGkql({ graph:file, ontology:"rattle", parameters:[], inputs:[], verbs:[], wires:[] }));
        reset(version + 1);
      }}>Create blank graph</Button>}
      <span className="space"/>
      {tutorial && number < 14 && <details className="terms">
        <summary><BookOpen size={15}/>GKQL words</summary>
        <dl>
          <dt>Projection</dt><dd>A rule that calculates a graph from its inputs.</dd>
          <dt>graph, ontology</dt><dd>The graph name and the module that defines its types. The module here is rattle.</dd>
          <dt>verbs, wires</dt><dd>The operations and their connections. Each wire goes from one operation ID to another.</dd>
          <dt>lit</dt><dd>A fixed value. The value stays the same for every row.</dd>
          <dt>ref</dt><dd>A column or property. Its value can change from row to row.</dd>
          <dt>fn, args</dt><dd>A function name and the values it uses. For example, == compares two values.</dd>
          <dt>param</dt><dd>The name of a parameter. The program gives its type and default value.</dd>
          <dt>identity</dt><dd>The rule that makes an ID from a key. Two crates with the same contents can have different IDs.</dd>
        </dl>
      </details>}
      <Button size="small" disabled={block || source === files[file]} icon={<RotateCcw size={14}/>} onClick={() => confirmReset(true)}>Reset file</Button>
      {restore && <div className="line">Remove the changes to {file}?
        <Button size="small" onClick={() => { edit(file, files[file]); reset(version + 1); confirmReset(false); }}>Reset</Button>
        <Button size="small" onClick={() => confirmReset(false)}>Cancel</Button>
      </div>}
    </div>
    <div className="program">
      {file === "model" ? <Model value={source} sources={question.sources} change={value => edit(file, value)}/> :
        <GkqlEditor key={file + version} file={{projection:"rattle." + file, file:"rattle." + file + ".gkql.json", language:"gkql"}}
          source={selected?.draft[file] ?? ""} recoveredText={source} initialTab={fresh ? "source" : "wires"} port={port}
          version={index} schemas={parseSchemas(selected?.view.schemas)} diagnostics={current ? diagnostics : undefined}
          store={publication ? undefined : preview} onEdit={value => edit(file, value)}
          trace={async limit => {
            const service = new EditorService("/archive", () => fetch("/archive", {method:"POST",headers:{"Content-Type":"application/json"},
              body:JSON.stringify({...send("trace"),tab,rowLimit:Number(limit)})}));
            return service.preview(id, {});
          }}/>
      }
    </div>
  </section>;
  const feedbackPanel = <div className="feedback" tabIndex={-1} ref={feedback}>
    {error ? <div role="alert" className="error">
      <CircleAlert/><div><strong>{destination ? "Check the result at " + clock(cuts[destination.index].time) : "Check your rule"}</strong>
        <p>{error}</p>{selected && !current && <p>The scene shows the last valid result at {clock(cuts[selected.index].time)}.</p>}</div>
    </div> : answer ? <div role="status" className="success"><CircleCheck/><div>
      <strong>{stage === 4 ? "Sattle restored the previous graphs." : example && !number ? "Both labels match the contents." : "Your rule works after each change."}</strong>
      {stage === 4 && <p>Your answer is still in the draft.</p>}
      {verdict?.debrief && <p>{verdict.debrief}</p>}
    </div></div> : null}
  </div>;
  return <FluentProvider theme={THEMES[theme]} data-theme={theme} style={{ colorScheme:colorScheme(theme) }} className={"archive " + theme + (editing ? " editing" : "")}>
    <header className="archive-toolbar">
      <button type="button" className="brand" aria-label="Course" disabled={block} onClick={() => menu(true)}><span><GraduationCap/></span>Rattle in Sattle</button>
      <button type="button" className="path-link" disabled={block} onClick={() => menu(true)}>
        <LibraryBig/>{tutorial ? "Unit " + (chapter+1) + ". " + chapters[chapter] : visits[visit]} <ChevronDown/>
      </button>
      <span className="space"/>
      {tutorial && <button type="button" className="progress" disabled={block} onClick={() => menu(true)}>
        <span>{completed.length} of 17 cases</span><progress max="17" value={completed.length}/></button>}
      <select aria-label="Theme" className="theme" value={theme} onChange={event => {
        chooseTheme(event.target.value as keyof typeof THEMES);
        try { sessionStorage.setItem("rattle.theme", event.target.value); } catch {}
      }}>
        <option value="light">Light</option><option value="dark">Dark</option><option value="contrast">High contrast</option>
      </select>
    </header>
    {course && <Course question={question} navigate={navigate} close={() => menu(false)} completed={completed}/>}
    <main className="study" ref={workspace} tabIndex={-1} aria-label={question.title}>
      <div className="location">
        <button type="button" onClick={() => menu(true)} disabled={block}><ChevronLeft/>{tutorial ? "All cases" : "All problems"}</button>
        <span>{question.titles[number]}</span>
        <span className="space"/>
        {tutorial && !question.missing && <button type="button" className="link" onClick={() => openEditor(!editing)}><Code2/>{editing ? "Explore the scene" : "Open the rule"}</button>}
      </div>
      <div className="archive-body">
        <div className="workspace" aria-busy={!!busy}>
          {tutorial && <Scene paused={paused} pause={pause} title={question.title} moment={moment} record={inspect}
            choose={(id, name) => { pick(id); if (name) selectGraph(name); if (!(example && number === 0)) see("result"); }}/>}
          {timeline}
          {editing && task}
        </div>
        <div className="activity">
          {editing ? editor : task}
          {feedbackPanel}
        </div>
      </div>
    </main>
    <footer className="archive-status">
      <div className="foot-content">
        <div className="phase">
          {tutorial && number < 14 && <>
            <button type="button" aria-pressed={example} disabled={block} onClick={() => !example && navigate({...selection,example:true})}>
              <BookOpen/>Learn</button>
            <button type="button" aria-pressed={!example} disabled={block} onClick={() => example && next()}><Code2/>Practice</button>
          </>}
          {help && <small>Hint used</small>}
        </div>
        <span className="space"/>
        <span role="status" className="work-status">{busy ? <><Spinner size="tiny"/>{busy}</> : current && editing ? "Draft ready" : ""}</span>
        <button type="button" className="primary" disabled={!!busy || lesson && !choice && !answer && draft[tutorialFile] === files[tutorialFile]}
          onClick={() => question.missing ? navigate({visit,number:question.missing[0][1],example:question.missing[0][1] < 14}) :
            answer ? last ? menu(true) : next() : publicationReady ? void check(stages[stage]) :
            !example && !editing ? openEditor(true) : void check()}>
          {nextAction}{nextAction !== "Check" && <ArrowRight/>}
        </button>
      </div>
    </footer>
  </FluentProvider>;
}

function Archive() {
  const [question, load] = useState<Question>();
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  async function navigate(selection: Selection) {
    wait(true);
    fail("");
    try {
      const next = await request<Question>({ action:"open", ...selection });
      load(next);
      const { visit, number, example } = next.selection;
      history.replaceState(null, "", "#" + visit + "/" + number + (example ? "/example" : ""));
    } catch (e) { fail((e as Error).message); }
    finally { wait(false); }
  }
  useEffect(() => {
    const openAddress = () => {
      const [visit, number, stage] = location.hash.slice(1).split("/");
      void navigate({ visit: Object.hasOwn(visits, visit) ? visit as Visit : "tutorial", number: Number(number ?? 0), example: !visit || stage === "example" });
    };
    openAddress();
    window.addEventListener("hashchange", openAddress);
    return () => window.removeEventListener("hashchange", openAddress);
  }, []);
  if (!pending && question && !error) return <Exercise key={question.id} question={question} navigate={navigate}/>;
  return <FluentProvider theme={THEMES.light} className="opening">
    {error ? <><p className="error" role="alert">{error}</p>
      <Button onClick={() => navigate({visit:"tutorial", number:0, example:true})}>Open the first case</Button></> :
      <Spinner label="Opening the archive…"/>}
  </FluentProvider>;
}

createTabster(window, {autoRoot:{}, controlTab:true});
createRoot(document.getElementById("app")!).render(<Archive/>);
