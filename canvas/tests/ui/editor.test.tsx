// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vitest";
import { History } from "../../src/app/history";
import type { Patch } from "../../src/core/model";
import { readGkql } from "../../src/editor/gkql";
import { EditorSession } from "../../src/editor/session";
import { ent, text, contains, rel } from "../../src/editor/patches";
import { runtime } from "../../src/state/runtime";
import { SOURCES } from "../../src/state/sources";
import { dispatch, useStore } from "../../src/state/store";
import { fakeEngine } from "../fixtures/editor-fake";
import { TreeSource } from "../fixtures/tree-source";
import { openApp } from "./helpers";

beforeAll(() => { SOURCES.push({ id: "tree-review", label: "Tree", make: () => new TreeSource() }); });

const P = "d:m/projection:p", OP = `${P}/op:f`;
const SPACE = "d:m/space:s", SECOND = "d:n/space:museum";
/** The module `m` with one projection, and a graph space with a master graph. */
const seed = (master: string) => {
  const graph = `${SPACE}/graph:${master}`;
  const edits = [ent("d:m", "Module", { name: text("m") }), ent(P, "Projection", { name: text("p"), purpose: text("view"), forward: { kind: "boolean", value: true } }), ent(OP, "Filter", { name: text("f") }), contains(P, OP, "op"),
    ent(SPACE, "GraphSpace"), contains("d:m", SPACE, "space"), ent(graph, "Graph", { name: text(master) }), contains(SPACE, graph, "graph"), rel(SPACE, "master", graph),
    rel(graph, "producedBy", P), rel(P, "outputOntology", "d:m"),
    ent("d:n", "Module", { name: text("n") }), ent("d:m@1", "Release"), rel("d:n", "imports", "d:m@1"), rel("d:m@1", "releaseOf", "d:m"),
    ent(SECOND, "GraphSpace"), contains("d:n", SECOND, "space"), ent(`${SECOND}/graph:gallery`, "Graph"), contains(SECOND, `${SECOND}/graph:gallery`, "graph"),
    rel(SECOND, "master", `${SECOND}/graph:gallery`), rel(`${SECOND}/graph:gallery`, "producedBy", P),
    ent("d:n/rows:Visit", "RowType"), ent(`${SECOND}/source:visits`, "Source"), contains(SECOND, `${SECOND}/source:visits`, "source"), rel(`${SECOND}/source:visits`, "provides", "d:n/rows:Visit")];
  return {
    entities: edits.filter((e) => e.kind === "entity").map((e) => (e as unknown as { after: never }).after),
    relationships: edits.filter((e) => e.kind === "relationship").map((e) => (e as unknown as { after: never }).after),
  };
};

/**
 * The dialog that the click opened. It is looked for with `hidden: true`: the modal management of the component library (tabster) hides the
 * other parts of the page from assistive technology with `aria-hidden` and does it after a delay, and on a busy machine a dialog opened right
 * after another test's dialog finds its own portal hidden by that late pass. The dialog is there (a condition that is met), and what the test
 * is about is what it holds, not whether the library has finished hiding the page behind it.
 */
const findDialog = () => screen.findByRole("dialog", { hidden: true });

/** The editor over an engine in memory, with the module `m` and one projection. */
async function openEditor(master = "master") {
  const eng = fakeEngine(seed(master));
  await openApp("tree-review", "data");
  // the catalog head the Text tab compares against
  (runtime.ws!.source as unknown as { catalogGraph: string }).catalogGraph = "catalog";
  (runtime.ws as unknown as { histories: Map<string, unknown> }).histories.set("catalog", new History({ version: { tenant: "demo", graph: "catalog", revision: "1" }, entities: [], relationships: [] }));
  runtime.session = await EditorSession.open(eng.svc);
  dispatch({ type: "editor/event", event: { t: "open" } });
  dispatch({ type: "editor/event", event: { t: "opened" } });
  dispatch({ type: "editor/summary", patch: { draft: "d1", base: "11", revision: "0", version: 1, module: "m", projection: P, diagnostics: [] } });
  dispatch({ type: "ui/view", view: "editor" });
  await screen.findByRole("tablist", { name: "Draft details" });
  return eng;
}

describe("the Text tab sends what is typed to the engine", () => {
  it("an edit typed and followed by a click within 0.7 s is not lost", async () => {
    const user = userEvent.setup();
    const eng = await openEditor();
    await user.click(await screen.findByRole("tab", { name: "Text" }));
    const box = await screen.findByLabelText("Text of module m");
    await user.click(box);
    await user.type(box, "x");
    await user.click(screen.getByRole("tab", { name: "Problems" }));          // blur, well inside the debounce
    await new Promise((r) => setTimeout(r, 900));
    expect(eng.calls.checkText, "the blur cancelled the pending check: the edit never reached the engine").toBeGreaterThan(0);
  }, 30000);
});

describe("the new projection dialog writes the projection's GKQL program and binds its graph in the module's space, or says why it cannot", () => {
  it("the graph it produces is named like the projection, not by its first letter", async () => {
    const user = userEvent.setup();
    await openEditor();
    await user.click(await screen.findByRole("button", { name: /New projection/ }));
    const dialog = await findDialog();
    await user.type(within(dialog).getByLabelText(/^Name/), "serviceView");
    expect((within(dialog).getByLabelText(/^Graph it produces in the space/) as HTMLInputElement).value).toBe("serviceView");
  }, 30000);

  it.each([
    ["master", "m", "m"], ["collection", "m", "m"], ["gallery", "n", "m"], ["visits", "n", "n"],
  ])("binds %s in %s to the new projection in %s", async (master, owner, module) => {
    const user = userEvent.setup();
    const eng = await openEditor(owner === "m" ? master : "master");
    // this engine keeps a text as sent and answers a module's text as stored; the projection a real engine lowers from the program is added here
    const keep = eng.svc.setDraftText.bind(eng.svc), pr = `d:${module}/projection:serviceView`;
    eng.svc.setDraftText = async (...a) => {
      const done = await keep(...a);
      if (a[1] === owner) return done;
      eng.g.apply({ from: eng.g.version, to: { ...eng.g.version!, revision: String(eng.rev) }, edits: [ent(pr, "Projection")] } as Patch);
      return done;
    };
    const check = eng.svc.check.bind(eng.svc);
    eng.svc.check = async (...a) => ({ ...(await check(...a)), modules: Object.fromEntries([...eng.files].map(([name, text]) => [name, { text }])) });
    eng.svc.releases = async () => [];
    await runtime.session!.storeText(owner, JSON.stringify({ module: owner, imports: owner === "m" ? [] : [{ module: "m", alias: "art" }], space: { graphs: [] } }));
    await user.click(await screen.findByRole("button", { name: /New projection/ }));
    const dialog = await findDialog();
    await user.type(within(dialog).getByLabelText(/^Name/), "serviceView");
    await user.type(within(dialog).getByLabelText(/^History/), "4");
    if (owner === "n") {
      await user.click(within(dialog).getByRole("button", { name: "Add graph input" }));
      await user.selectOptions(within(dialog).getByLabelText(/^Graph space/), owner);
      expect((within(dialog).getByLabelText("Fed by graph") as HTMLSelectElement).value).toBe("gallery");
    }
    if (module === "n") {
      await user.selectOptions(within(dialog).getByLabelText(/^Projection module/), module);
      await user.click(within(dialog).getByRole("button", { name: "Remove" }));
      await user.click(within(dialog).getByRole("button", { name: "Add rows input" }));
      await user.type(within(dialog).getByLabelText("Port"), "master");
      expect((within(dialog).getByLabelText("Row type") as HTMLInputElement).value).toBe("n.Visit");
    }
    await user.click(within(dialog).getByRole("button", { name: "Add parameter" }));
    await user.type(within(dialog).getByLabelText("Parameter"), "minReady");
    await user.type(within(dialog).getByLabelText("Default"), "0");
    if (module === "n") {
      await user.click(within(dialog).getByRole("button", { name: "Edit projection" }));
      const editor = within(await findDialog());
      await user.click(await editor.findByRole("option", { name: /master.*rows/ }));
      await user.click(editor.getByRole("button", { name: "Add operation" }));
      await user.click(await screen.findByRole("menuitem", { name: "nodes" }));
      await user.click(editor.getByRole("button", { name: "Add rule" }));
      await user.type(editor.getByLabelText("Rule"), "recordVisit");
      await user.click(editor.getByRole("button", { name: "Add node" }));
      await user.type(editor.getByLabelText("Node type"), "Visit");
      await user.selectOptions(editor.getByLabelText("Identity expression"), "Identity");
      await user.type(editor.getByLabelText("Identity domain"), "visit");
      await user.click(editor.getByRole("button", { name: "Add argument" }));
      await user.type(editor.getByLabelText("Argument 1 column"), "name");
      expect(eng.files.size).toBe(1);
      await user.click(editor.getByRole("button", { name: "Check & store" }));
      expect(readGkql(eng.files.get("n.serviceView.gkql.json")!)).toMatchObject({
        verbs: [{ id: "master", verb: "rows", source: "master" }, { id: "nodes", verb: "nodes", rule: "recordVisit" }],
        wires: [{ from: "master", to: "nodes" }],
      });
    } else await user.click(within(dialog).getByRole("button", { name: "Create projection" }));
    await waitFor(() => expect(JSON.parse(eng.files.get(owner)!).space.graphs).toEqual([{ name: "serviceView", projection: module === owner ? "serviceView" : "art.serviceView", inputs: { master } }]));
    const input = module === "n" ? { name: "master", rows: "n.Visit" } : { name: "master", ontology: "m" };
    expect(readGkql(eng.files.get(`${module}.serviceView.gkql.json`)!)).toMatchObject({ graph: "serviceView", ontology: module, history: 4, inputs: [input], parameters: [{ name: "minReady", kind: "Integer", default: 0 }] });
    expect(useStore.getState().editor.projection).toBe(pr);
  }, 30000);

  it("a graph name the space has already says why it cannot be made and stores nothing", async () => {
    const user = userEvent.setup();
    const eng = await openEditor();
    await user.click(await screen.findByRole("button", { name: /New projection/ }));
    const dialog = await findDialog();
    await user.type(within(dialog).getByLabelText(/^Name/), "master");
    await user.selectOptions(within(dialog).getByLabelText(/^Output ontology/), "d:m");
    await user.selectOptions(within(dialog).getByLabelText("Expects ontology"), "d:m");
    await user.click(within(dialog).getByRole("button", { name: "Create projection" }));
    expect(await within(dialog).findByText("graph master already exists in the space")).toBeDefined();
    expect(eng.files.size).toBe(0);
  }, 30000);
});

describe("the Editor tab on a source without the engine says why it cannot open", () => {
  it("shows the reason and stops spinning", async () => {
    await openApp("tree-review", "data");
    runtime.session = null;
    dispatch({ type: "editor/open" });
    dispatch({ type: "ui/view", view: "editor" });
    await waitFor(() => expect(useStore.getState().editor.phase.t).not.toBe("opening"), { timeout: 3000 });
    const phase = useStore.getState().editor.phase;
    expect(phase.t === "failed" ? phase.message : phase.t, "the error is overwritten and the tab spins forever").toMatch(/engine/i);
  }, 30000);
});
