// The GKQL editor's calculations and its state machine: every action as a pure step, checked on one small program.
import { describe, expect, it } from "vitest";
import { appendVerb, authorableVerbs, checkGkql, connect, focusOf, portsFor, printGkql, readGkql, rowsByVerb, spanOf, verbAt, verbStyle, type GkqlProgram } from "../src/editor/gkql";
import { composeGkql, coreGkql, type GkqlPlugin } from "../src/editor/gkql-language";
import { checkStep, openCheck, openModel, step, type GkqlCheck, type GkqlCheckEvent, type GkqlEvent, type GkqlModel } from "../src/editor/gkql-editing";

const program: GkqlProgram = {
  graph: "p", ontology: "m", inputs: [{ name: "master", ontology: "m" }], parameters: [],
  verbs: [
    { id: "match", verb: "graph-match", graph: "master", pattern: { nodes: [{ var: "n", label: "Node" }] } },
    { id: "keep", verb: "where", condition: { lit: true } },
    { id: "out", verb: "nodes", target: { nodes: [] } },
  ],
  wires: [{ from: "match", to: "keep" }, { from: "keep", to: "out" }],
};
const text = printGkql(program);
const P = "d:m/projection:p";
const run = (events: GkqlEvent[], m: GkqlModel = openModel(text)) => events.reduce(step, m);
const verbs = (m: GkqlModel) => m.program?.verbs.map((v) => v.id);

describe("the editor's own check", () => {
  it.each<[string, Partial<GkqlProgram>, { focus: string; message: string }[]]>([
    ["a whole program", {}, []],
    ["an unconnected input", { wires: [{ from: "match", to: "keep" }] }, [{ focus: "verb:out", message: "the input of out is not connected" }]],
    ["a wire to an operation the program lacks", { wires: [...program.wires, { from: "gone", to: "out" }] }, [{ focus: "wire:gone>out.in", message: "the wire gone → out joins an operation the program does not have" }]],
    ["a port the verb does not have", { wires: [...program.wires, { from: "match", to: "out", port: "left" }] }, [{ focus: "wire:match>out.left", message: "out has no input left" }]],
    ["a missing source graph", { inputs: [] }, [{ focus: "verb:match", message: "match needs a source graph" }]],
    ["two operations with one name", { verbs: [...program.verbs, { id: "keep", verb: "where", condition: { lit: true } }], wires: [...program.wires, { from: "match", to: "keep" }] }, [{ focus: "verb:keep", message: "two operations are named keep" }]],
    ["a cycle", { verbs: [...program.verbs, { id: "again", verb: "where" }], wires: [{ from: "match", to: "keep" }, { from: "keep", to: "again" }, { from: "again", to: "keep" }, { from: "keep", to: "out" }] }, [{ focus: "verb:keep", message: "keep reads its own output" }, { focus: "verb:again", message: "again reads its own output" }]],
  ])("%s", (_, patch, problems) => expect(checkGkql({ ...program, ...patch })).toEqual(problems));
});

describe("an engine diagnostic names an element of the program", () => {
  it.each([
    ["a verb", `${P}/verb:keep`, "verb:keep"],
    ["an operator lowered from a verb", `${P}/op:keep_2`, "verb:keep"],
    ["a wire", `${P}/wire:match>keep.in`, "wire:match>keep.in"],
    ["an input port", `${P}/port:master`, "port:master"],
    ["a port of a lowered operator", `${P}/op:keep_1/port:in`, "verb:keep"],
    ["a verb the program does not have", `${P}/verb:gone`, null],
    ["the whole projection", P, null],
    ["another projection", "d:m/projection:q/verb:keep", null],
  ])("%s", (_, focus, element) => expect(focusOf(program, P, focus)).toBe(element));
});

describe("connecting two operations", () => {
  const join: GkqlProgram = { ...program, verbs: [...program.verbs, { id: "both", verb: "join", kind: "inner", on: [] }], wires: [...program.wires, { from: "match", to: "both", port: "left" }] };
  it.each<[string, GkqlProgram, string, string, string]>([
    ["takes the free port", { ...program, wires: [{ from: "match", to: "keep" }] }, "keep", "out", "keep>out.in"],
    ["takes the right port of a join when left is used", join, "keep", "both", "keep>both.right"],
  ])("%s", (_, p, from, to, wire) => {
    const r = connect(p, from, to);
    if (typeof r === "string") throw new Error(r);
    expect(r.wires.map((w) => `${w.from}>${w.to}.${w.port ?? "in"}`)).toContain(wire);
  });
  it("keeps repeated inputs on a union independently selectable", () => {
    const p = appendVerb(program, "union");
    const twice = run([{ t: "connect-start", from: "keep" }, { t: "connect-end", to: "union" }, { t: "connect-start", from: "keep" }, { t: "connect-end", to: "union" }], openModel(printGkql(p)));
    const focus = "wire:keep>union.in#2";
    expect(checkGkql(twice.program!)).toEqual([]);
    expect(step(twice, { t: "select", focus }).selected).toBe(focus);
    expect(step(twice, { t: "remove", focus }).program?.wires).toEqual([...program.wires, { from: "keep", to: "union" }]);
  });
  it.each([
    ["into a source", "keep", "match", "match reads no other operation"],
    ["from downstream", "out", "keep", "out cannot feed keep: it is an output or reads from keep"],
    ["into a full port", "match", "out", "every input of out is connected; change one in the Operation panel"],
  ])("refuses %s", (_, from, to, reason) => expect(connect(program, from, to)).toBe(reason));
});

describe("the rows after each verb in a preview", () => {
  it.each<[string, { op: string; rows: string }[], Record<string, string>]>([
    ["one operator per verb", [{ op: `${P}/op:match_1`, rows: "40" }, { op: `${P}/op:keep_1`, rows: "12" }], { "verb:match": "40", "verb:keep": "12" }],
    ["a verb's last operator is its output", [{ op: `${P}/op:match_1`, rows: "40" }, { op: `${P}/op:match_2`, rows: "30" }], { "verb:match": "30" }],
    ["operators of another projection are left out", [{ op: "d:m/projection:q/op:keep_1", rows: "9" }], {}],
    ["a sink has no count", [{ op: `${P}/op:out_1`, rows: "0" }], {}],
    ["an operator of no verb of the program is left out", [{ op: `${P}/op:gone_1`, rows: "9" }], {}],
  ])("%s", (_, operators, rows) => expect(Object.fromEntries(rowsByVerb(program, P, operators))).toEqual(rows));
});

describe("the palette", () => {
  // the verbs the engine lowers (GkqlSource.Lower), each with its group in the Add operation menu and its input ports
  it.each([
    ["graph-match", "input", []], ["rows", "input", []], ["values", "input", []],
    ["where", "transform", ["in"]], ["project", "transform", ["in"]], ["extend", "transform", ["in"]], ["distinct", "transform", ["in"]],
    ["retain", "transform", ["in"]], ["traverse", "transform", ["in"]],
    ["union", "aggregate", ["in"]], ["join", "aggregate", ["left", "right"]], ["summarize", "aggregate", ["in"]], ["window", "aggregate", ["in"]],
    ["series", "aggregate", ["in"]], ["fold", "aggregate", ["in", "policy"]], ["fixpoint", "aggregate", ["in", "edges"]],
    ["nodes", "output", ["in"]], ["edges", "output", ["in"]], ["link", "output", ["in"]],
  ] as const)("%s is authorable, in %s, with inputs %j", (verb, style, ports) => {
    expect(authorableVerbs).toContain(verb);
    expect(verbStyle(verb)).toBe(style);
    expect(portsFor(verb)).toEqual(ports);
    const added = appendVerb(program, verb);
    expect(added.verbs.at(-1)!.verb).toBe(verb);
    expect(readGkql(printGkql(added))).toEqual(added);
  });
  const plugin: GkqlPlugin = {
    nodes: [{ verb: "choose-path", description: "Choose an input.", group: "aggregate",
      ports: [{ name: "main" }, { name: "others", min: 2, many: true }, { name: "fallback", min: 0 }],
      fields: { route: { kind: "input", label: "Route", accepts: "ontology" }, settings: { kind: "record", label: "Settings",
        fields: { limit: { kind: "number", label: "Limit", initial: 3 } } } } }],
  };
  it("uses the same plugin for creation, graph edits, port counts and validation", () => {
    const language = composeGkql(coreGkql, plugin);
    const p = appendVerb(program, "choose-path", language);
    expect(p.verbs.at(-1)).toEqual({ id: "choose_path", verb: "choose-path", route: "master", settings: { limit: 3 } });
    expect(portsFor("choose-path", language)).toEqual(["main", "others", "fallback"]);
    expect(checkGkql(p, language).map((x) => x.message)).toEqual(["the main input of choose_path is not connected", "choose_path needs at least 2 connections on others."]);
    let m = openModel(printGkql(p), language);
    for (const from of ["keep", "match", "keep"]) m = run([{ t: "connect-start", from }, { t: "connect-end", to: "choose_path" }], m);
    expect(checkGkql(m.program!, language)).toEqual([]);
    expect(m.program!.wires.slice(-3).map((w) => w.port)).toEqual(["main", "others", "others"]);
    expect(run([{ t: "undo" }, { t: "redo" }], m).text).toBe(m.text);
    expect(appendVerb(program, "choose-path")).toBe(program);
    expect(() => composeGkql(plugin, plugin)).toThrow(/Duplicate/);
  });
  it("keeps the installed menu unambiguous", () => expect(new Set(authorableVerbs).size).toBe(authorableVerbs.length));
});

describe("a verb's place in the text", () => {
  it.each(["match", "keep", "out"])("%s spans its own object and the caret inside it selects it", (id) => {
    const span = spanOf(text, id)!;
    expect(JSON.parse(text.slice(...span)).id).toBe(id);
    expect(verbAt(text, program, span[0] + 2)).toBe(id);
  });
  it("keeps comments in source edits and skips them during selection", () => {
    const commented = '// {"id":"keep"}\n' + text.replace('"graph":', '/* { */ "graph":');
    expect(readGkql(commented)).toEqual(program);
    expect(JSON.parse(commented.slice(...spanOf(commented, "keep")!)).id).toBe("keep");
    expect(openModel(commented).text).toBe(commented);
  });
  it("outside every verb nothing is selected", () => expect(verbAt(text, program, 1)).toBeNull());
});

describe("each action of the editor", () => {
  const withVerb = (id: string): GkqlProgram => ({ ...program, verbs: [...program.verbs, { id, verb: "where" }] });
  it.each<[string, GkqlEvent[], (m: GkqlModel) => unknown, unknown]>([
    ["remove a verb takes its wires along", [{ t: "remove", focus: "verb:keep" }], (m) => [verbs(m), m.program?.wires], [["match", "out"], []]],
    ["remove a wire", [{ t: "remove", focus: "wire:keep>out.in" }], (m) => m.program?.wires, [{ from: "match", to: "keep" }]],
    ["undo restores the text", [{ t: "remove", focus: "verb:keep" }, { t: "undo" }], (m) => m.text, text],
    ["redo applies it again", [{ t: "remove", focus: "verb:keep" }, { t: "undo" }, { t: "redo" }], (m) => verbs(m), ["match", "out"]],
    ["a new edit clears redo", [{ t: "remove", focus: "verb:keep" }, { t: "undo" }, { t: "remove", focus: "verb:out" }], (m) => m.future, []],
    ["a typing burst is one undo step", [{ t: "type", text: text + " " }, { t: "type", text: text + "  " }, { t: "undo" }], (m) => m.text, text],
    ["selecting ends a typing burst", [{ t: "type", text: text + " " }, { t: "select", focus: null }, { t: "type", text: text + "  " }, { t: "undo" }], (m) => m.text, text + " "],
    ["keystrokes in one side panel field are one undo step", [{ t: "change", program: withVerb("a"), burst: "f" }, { t: "change", program: withVerb("ab"), burst: "f" }, { t: "undo" }], (m) => m.text, text],
    ["a keystroke in another field starts an undo step", [{ t: "change", program: withVerb("a"), burst: "f" }, { t: "change", program: withVerb("ab"), burst: "g" }, { t: "undo" }], (m) => verbs(m), ["match", "keep", "out", "a"]],
    ["a field and the text are separate bursts", [{ t: "change", program: withVerb("a"), burst: "f" }, { t: "type", text: text + " " }, { t: "undo" }], (m) => verbs(m), ["match", "keep", "out", "a"]],
    ["an invalid text keeps the last good program", [{ t: "type", text: "{" }], (m) => [m.error !== null, verbs(m)], [true, ["match", "keep", "out"]]],
    ["a valid text replaces the program", [{ t: "type", text: printGkql({ ...program, verbs: program.verbs.slice(0, 1), wires: [] }) }], (m) => [m.error, verbs(m)], [null, ["match"]]],
    ["moving a card changes layout only", [{ t: "move", id: "keep", to: { x: 40.4, y: 7 } }], (m) => [m.text === text, m.past.length, m.moved], [true, 0, { keep: { x: 40, y: 7 } }]],
    ["select names an element", [{ t: "select", focus: "wire:match>keep.in" }], (m) => m.selected, "wire:match>keep.in"],
    ["select of an unknown element selects nothing", [{ t: "select", focus: "verb:gone" }], (m) => m.selected, null],
    ["removing the selected verb clears the selection", [{ t: "select", focus: "verb:keep" }, { t: "remove", focus: "verb:keep" }], (m) => m.selected, null],
    ["connect from a card to another", [{ t: "remove", focus: "wire:keep>out.in" }, { t: "connect-start", from: "keep" }, { t: "connect-end", to: "out" }], (m) => [m.gesture.t, m.text, m.selected], ["idle", text, "verb:out"]],
    ["a refused connect says why and changes nothing", [{ t: "connect-start", from: "out" }, { t: "connect-end", to: "keep" }], (m) => [m.gesture.t, m.text, m.notice], ["idle", text, "out cannot feed keep: it is an output or reads from keep"]],
    ["cancel ends the gesture", [{ t: "connect-start", from: "keep" }, { t: "connect-cancel" }], (m) => [m.gesture.t, m.past.length], ["idle", 0]],
    ["a change can select what it made", [{ t: "change", program: { ...program, verbs: [...program.verbs, { id: "x", verb: "where" }] }, select: "verb:x" }], (m) => m.selected, "verb:x"],
    ["replace is one undo step, not a typing burst", [{ t: "replace", text: printGkql({ ...program, verbs: [], wires: [] }) }, { t: "type", text: text + " " }, { t: "undo" }], (m) => verbs(m), []],
    ["an edit of the graph waits for a valid text", [{ t: "type", text: "{" }, { t: "remove", focus: "verb:keep" }], (m) => [m.text, verbs(m), m.notice !== null], ["{", ["match", "keep", "out"], true]],
    ["load replaces the text without history", [{ t: "load", text: printGkql({ ...program, verbs: [] , wires: [] }) }], (m) => [verbs(m), m.past.length], [[], 0]],
  ])("%s", (_, events, read, expected) => expect(read(run(events))).toEqual(expected));
});

describe("the engine's check of the text", () => {
  const idle: GkqlCheck = { phase: "idle" }, checking: GkqlCheck = { phase: "checking" }, checked: GkqlCheck = { phase: "checked" };
  const refused: GkqlCheck = { phase: "error", message: "no" };
  it.each([[true, checked], [false, idle]] as const)("a draft whose check passed is %s opens as %o", (passed, state) => expect(openCheck(passed)).toEqual(state));
  it.each<[GkqlCheck, GkqlCheckEvent, GkqlCheck]>([
    [checked, { t: "edit" }, idle], [refused, { t: "edit" }, idle], [idle, { t: "edit" }, idle],
    [idle, { t: "start" }, checking], [checked, { t: "start" }, checking], [refused, { t: "start" }, checking], [checking, { t: "start" }, checking],
    [checking, { t: "answer", error: null }, checked], [checking, { t: "answer", error: "no" }, refused],
    [idle, { t: "answer", error: null }, idle], [checked, { t: "answer", error: "no" }, checked],
    [checked, { t: "fail", message: "no" }, refused], [idle, { t: "fail", message: "no" }, refused],
  ])("%o on %o is %o", (from, event, to) => expect(checkStep(from, event)).toEqual(to));
});
