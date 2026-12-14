// One editing session: a draft on the engine, the browser's copy of its catalog graph, and the undo and redo stacks.
import { diffGraphs } from "../core/diff";
import { Catalog, moduleOfId } from "../core/catalog";
import { Graph } from "../core/graph";
import type { Edit, Patch } from "../core/model";
import type { EngineDiagnostic } from "../source/types";
import { coalesce, invertEdits } from "./patches";
import { canEditGkqlStructure, readGkqlJson } from "./gkql";
import type { Palette } from "./palette";
import { EngineError, type Applied, type Draft, type EditorService, type Preview, type ProjectionFile } from "./service";

export const MAX_UNDO = 99;

export type Step = { label: string; edits: Edit[] } | { label: string; created?: ProjectionFile; files: { name: string; before: string | null; after: string | null }[] };
export type Outcome = { ok: true; applied: Applied } | { ok: false; error: string; code?: string; element?: string };

export class EditorSession {
  readonly #undo: Step[] = [];
  readonly #redo: Step[] = [];
  #diagnostics: EngineDiagnostic[] = [];
  #texts: Readonly<Record<string, string>> = {};
  #baseTexts: Readonly<Record<string, string>> = {};
  readonly #localText = new Map<string, string>();
  #writing?: string;
  #version = 0;
  #schemas: Record<string, import("./service").OperatorSchema[]> = {};
  #graph: Graph;
  #revision: string;
  #files: ReadonlyMap<string, ProjectionFile>;
  private cat: { version: number; catalog: Catalog } | null = null;

  private constructor(readonly svc: EditorService, readonly palette: Palette, readonly draft: Draft, graph: Graph, revision: string, files: ProjectionFile[]) {
    this.#graph = graph; this.#revision = revision; this.#files = new Map(files.map((f) => [f.projection, f]));
  }

  /** the browser's copy of the draft's catalog graph; only the session changes it */
  get graph(): Graph { return this.#graph; }
  get revision(): string { return this.#revision; }
  /** bumped by every change of the graph, so views can tell */
  get version(): number { return this.#version; }
  get diagnostics(): readonly EngineDiagnostic[] { return this.#diagnostics; }
  /** canonical text per module, as of the last answer: a new object whenever a text changed, never changed in place */
  get texts(): Readonly<Record<string, string>> { return this.#texts; }
  noteLocalText(file: string, text: string): void {
    if (this.#writing !== file && this.#texts[file] === text) this.#localText.delete(file);
    else this.#localText.set(file, text);
  }
  get pendingFiles(): string[] { return [...this.#localText.keys()]; }
  localText(file: string): string | undefined { return this.#localText.get(file); }
  recoveredText(): Readonly<Record<string, string>> {
    return { ...Object.fromEntries(Object.entries(this.#texts).filter(([file, text]) => text !== this.#baseTexts[file])), ...Object.fromEntries(this.#localText) };
  }
  /** engine 3.21: the columns after each operator, by projection id, from the last check or patch answer that carried them */
  get schemas(): Readonly<Record<string, readonly import("./service").OperatorSchema[]>> { return this.#schemas; }
  get undoStack(): readonly Step[] { return this.#undo; }
  get redoStack(): readonly Step[] { return this.#redo; }
  /** A projection's file and language (`projection` is `module.name`): as the space lists it, or as this session stored it for a new projection. */
  fileOf(projection: string): ProjectionFile | undefined {
    const file = `${projection}.gkql.json`;
    return this.#files.get(projection) ?? (this.#texts[file] !== undefined ? { projection, file, language: "gkql" } : undefined);
  }

  static async open(svc: EditorService, base?: string): Promise<EditorSession> {
    const [palette, draft, files] = await Promise.all([svc.palette(), svc.createDraft(base), svc.projectionFiles()]);
    const snap = await svc.snapshot(draft.draft);
    const s = new EditorSession(svc, palette, draft, Graph.fromSnapshot(snap), draft.revision, files);
    const checked = await svc.check(draft.draft);
    s.absorb(checked);
    s.#baseTexts = s.#texts;
    return s;
  }

  get catalog(): Catalog {
    if (!this.cat || this.cat.version !== this.#version) this.cat = { version: this.#version, catalog: new Catalog(this.#graph) };
    return this.cat.catalog;
  }
  get ok(): boolean { return !this.#diagnostics.some((d) => d.severity === "error"); }

  private absorb(a: Pick<Applied, "diagnostics" | "modules" | "schemas">): void {
    this.#diagnostics = a.diagnostics;
    if (a.schemas) this.#schemas = a.schemas;
    const changed = Object.entries(a.modules).filter(([m, v]) => v.text !== undefined && v.text !== this.#texts[m]);
    if (changed.length) {
      const texts = { ...this.#texts };
      for (const [m, value] of changed) {
        if (value.text === null) delete texts[m];
        else texts[m] = value.text;
      }
      this.#texts = texts;
    }
  }

  private patchOf(edits: Edit[]): Patch {
    const v = (rev: string) => ({ tenant: this.#graph.version?.tenant ?? "", graph: this.#graph.version?.graph ?? "catalog", revision: rev });
    return { from: v(this.#revision), to: v(String(Number(this.#revision) + 1)), projection: "catalog", profile: "extensionalFinite", edits, cause: { inputs: [], configurationVersion: "0" } };
  }

  /**
   * Every engine call on the draft, one after the other: two started together (a double click on Undo, a preview during an edit) read the stack
   * and the revision one after the other, not both from the same state.
   */
  private tail: Promise<unknown> = Promise.resolve();
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(fn, fn);
    this.tail = run.catch(() => {});
    return run;
  }

  /** Apply edits to the draft. `record` false is for undo and redo themselves. A rejected patch changes nothing, here or on the engine. */
  private async send(edits: Edit[]): Promise<Outcome> {
    if (edits.length === 0) return { ok: false, error: "nothing to change" };
    const patch = this.patchOf(edits);
    try {
      const applied = await this.svc.applyPatch(this.draft.draft, patch, this.#revision);
      const res = this.#graph.apply(patch);
      if (!res.ok) { await this.resyncNow(); return { ok: false, error: `the browser copy of the draft was out of step (${res.conflicts[0]?.message}); reloaded it` }; }
      this.#revision = applied.revision;
      this.#version++;
      this.absorb(applied);
      return { ok: true, applied };
    } catch (e) {
      if (e instanceof EngineError) { if (e.code === "UnknownDraft") throw e; if (e.code === "StaleRevision" || e.code === "GuardFailed") await this.resyncNow().catch(() => {}); return { ok: false, error: e.message, code: e.code, element: e.element }; }
      return { ok: false, error: (e as Error).message };
    }
  }

  apply(all: Edit[], label: string): Promise<Outcome> { return this.serial(() => this.applyNow(all, label)); }
  private async applyNow(all: Edit[], label: string): Promise<Outcome> {
    const edits = coalesce(all);
    const r = await this.send(edits);
    if (r.ok) {
      this.#undo.push({ label, edits });
      if (this.#undo.length > MAX_UNDO) this.#undo.shift();
      this.#redo.length = 0;
    }
    return r;
  }
  undo(): Promise<Outcome | null> { return this.serial(() => this.replay(true)); }
  redo(): Promise<Outcome | null> { return this.serial(() => this.replay(false)); }
  private async replay(undo: boolean): Promise<Outcome | null> {
    const from = undo ? this.#undo : this.#redo, to = undo ? this.#redo : this.#undo;
    const step = from.at(-1);
    if (!step) return null;
    let r: Outcome | null = null;
    if ("files" in step) {
      if (step.files.some((f) => this.#localText.has(f.name))) return { ok: false, error: "Store or undo your local changes first." };
      if (step.files.some(f => (this.#texts[f.name] ?? null) !== (undo ? f.after : f.before)))
        return { ok: false, error: "A restored file has changed. Check the draft." };
      const files = undo && step.created ? [...step.files].reverse() : step.files;
      for (const file of files) {
        r = await this.storeTextNow(file.name, undo ? file.before : file.after);
        if (!r.ok || (step.created && !r.applied.ok)) {
          if (!step.created) return r;
          if (!r.ok) await this.resyncNow();
          const error = r.ok ? { ok: false as const, error: r.applied.diagnostics[0]?.message ?? "Check the draft." } : r;
          for (const undoFile of [...files].reverse()) {
            const original = undo ? undoFile.after : undoFile.before;
            if ((this.#texts[undoFile.name] ?? null) === original) continue;
            const restored = await this.storeTextNow(undoFile.name, original);
            if (!restored.ok) return restored;
          }
          return error;
        }
      }
      if (step.created) {
        const files = new Map(this.#files);
        if (undo) files.delete(step.created.projection);
        else files.set(step.created.projection, step.created);
        this.#files = files;
      }
    } else r = await this.send(undo ? invertEdits(step.edits) : step.edits);
    if (r?.ok) { from.pop(); to.push(step); }
    return r;
  }

  /**
   * A change composed from the draft when the queue reaches it: `compose` reads the graph then, so its edits start from the revision they apply to.
   * A new projection stores its file, then adds the space binding as structural edits or in the native module.
   */
  change(compose: (graph: Graph) => { edits: Edit[]; label: string; file?: ProjectionFile & { text: string }; module?: { name: string; text: string } } | null): Promise<Outcome | null> {
    return this.serial(async () => {
      const c = compose(this.#graph);
      if (!c) return null;
      if (c.module && c.file) {
        const before = this.#texts[c.module.name];
        const outcome = await this.createNativeProjection(c.file, c.module);
        if (outcome.ok) {
          const { projection, file, language } = c.file;
          const created = { projection, file, language };
          this.#files = new Map(this.#files).set(projection, created);
          this.#undo.push({ label: c.label, created, files: [
            { name: file, before: null, after: this.#texts[file] },
            { name: c.module.name, before, after: this.#texts[c.module.name] },
          ] });
          if (this.#undo.length > MAX_UNDO) this.#undo.shift();
          this.#redo.length = 0;
        }
        return outcome;
      }
      const stored = c.file ? await this.storeTextNow(c.file.file, c.file.text) : null;
      if (stored && !stored.ok) return stored;
      if (c.file) { const { projection, file, language } = c.file; this.#files = new Map(this.#files).set(projection, { projection, file, language }); }
      return c.edits.length ? this.applyNow(c.edits, c.label) : stored;
    });
  }

  private async createNativeProjection(file: ProjectionFile & { text: string }, module: { name: string; text: string }): Promise<Outcome> {
    if (this.#localText.has(module.name)) return { ok: false, error: `Store the changes to ${module.name} before creating a projection.` };
    if (this.#texts[file.file] !== undefined) return { ok: false, error: `The draft already contains ${file.file}.` };
    const before = this.#texts[module.name];
    const stored = await this.storeTextNow(file.file, file.text);
    const bound = stored.ok && stored.applied.ok ? await this.storeTextNow(module.name, module.text) : stored;
    if (bound.ok && bound.applied.ok) return bound;
    if (!bound.ok) {
      try { await this.resyncNow(); } catch { return bound; }
    }

    // A rejected candidate stays in the engine draft so it can be edited. Restore this attempted creation instead.
    if (this.#texts[module.name] !== before) {
      const restored = await this.storeTextNow(module.name, before);
      if (!restored.ok) return restored;
    }
    if (this.#localText.has(module.name)) return { ok: false, error: `Store the changes to ${module.name} before creating a projection.` };
    if (this.#texts[file.file] !== undefined) {
      const removed = await this.storeTextNow(file.file, null);
      if (!removed.ok) return removed;
    }
    return bound.ok ? { ok: false, error: bound.applied.diagnostics[0]?.message ?? "The engine rejected the new projection." } : bound;
  }

  /** Restore a release of a module into the draft: the engine applies it itself and answers the patch, which joins the draft as one undo step (an empty one is none). */
  restore(digest: string): Promise<void> {
    return this.serial(async () => {
      const applied = await this.svc.restore(this.draft.draft, digest);
      if (!applied.patch) return this.resyncNow();
      const edits = applied.patch.edits;
      const files = Object.entries(applied.modules)
        .filter(([name, entry]) => entry.changed !== undefined && (this.#texts[name] ?? null) !== entry.text)
        .map(([name, entry]) => ({ name, before: this.#texts[name] ?? null, after: entry.text }));
      // an empty patch still moves the revision: the browser copy follows it, or the next edit starts from a revision the engine has left
      const r = this.#graph.apply(applied.patch);
      if (!r.ok) await this.resyncNow();
      if (files.length || edits.length) {
        this.#undo.push(files.length ? { label: "restore release", files } : { label: "restore release", edits });
        if (this.#undo.length > MAX_UNDO) this.#undo.shift();
        this.#redo.length = 0;
      }
      this.#revision = applied.revision;
      this.#version++;
      this.absorb(applied);
    });
  }

  /** Evaluate the draft without committing it (the engine replays the retained inputs into a fresh engine). */
  preview(body: Parameters<EditorService["preview"]>[1]): Promise<Preview> { return this.serial(() => this.svc.preview(this.draft.draft, body)); }

  /**
   * Commit the draft. With `version`, the module header of `module` names it first (an edit of the text, checked by the engine); a text that
   * does not check commits nothing. The session ends with a commit: nothing may follow it on this draft.
   */
  commit(module: string, version: string | undefined, expectedCatalogRevision: string): Promise<{ catalogRevision: string; modules: string[] }> {
    return this.serial(async () => {
      if (this.#localText.size) throw new Error("Store your local changes before committing.");
      if (version) {
        const text = this.#texts[module];
        if (!text || !canEditGkqlStructure(text)) throw new Error("Change the version in the module file to keep all numbers exact.");
        const document = readGkqlJson(text) as { module: string; version: string };
        if (document.module !== module) throw new Error("Check the module name.");
        if (document.version !== version) {
          const stored = await this.storeTextNow(module, JSON.stringify({ ...document, version }, null, 2) + "\n");
          if (!stored.ok) throw new Error(stored.error);
          if (!stored.applied.ok) throw new Error(stored.applied.diagnostics[0]?.message ?? "Check the module version.");
        }
      }
      return this.svc.commit(this.draft.draft, expectedCatalogRevision);
    });
  }

  /** Drop the draft on the engine once the calls before it are done; a failure is no error (the draft is gone either way for the author). */
  discard(): Promise<void> { return this.serial(() => this.svc.discard(this.draft.draft).catch(() => {})); }

  /**
   * Store a projection file's text in the draft. The draft's facts follow from the text (a text that does not lower changes none, its errors
   * are in the check), so the graph is read again. Not a step of this undo stack: the text editor keeps the text's own history.
   */
  storeText(file: string, text: string): Promise<Outcome> { return this.serial(() => this.storeTextNow(file, text)); }
  private async storeTextNow(file: string, text: string | null): Promise<Outcome> {
    this.#writing = file;
    try {
      const applied = await this.svc.setDraftText(this.draft.draft, file, text, this.#revision);
      await this.resyncNow();
      if (this.#localText.get(file) === text) this.#localText.delete(file);
      return { ok: true, applied };
    } catch (e) {
      if (e instanceof EngineError) { if (e.code === "UnknownDraft") throw e; if (e.code === "StaleRevision") await this.resyncNow().catch(() => {}); return { ok: false, error: e.message, code: e.code, element: e.element }; }
      return { ok: false, error: (e as Error).message };
    } finally {
      this.#writing = undefined;
      if (this.#localText.get(file) === this.#texts[file]) this.#localText.delete(file);
    }
  }

  resync(): Promise<void> { return this.serial(() => this.resyncNow()); }
  private async resyncNow(): Promise<void> {
    const snap = await this.svc.snapshot(this.draft.draft);
    this.#graph = Graph.fromSnapshot(snap);
    this.#revision = snap.version.revision;
    this.#version++;
    this.absorb(await this.svc.check(this.draft.draft));
  }

  /**
   * Text to graph: the engine parses the module text; the draft is edited by the difference between its graph and the parsed one
   * (restricted to that module's elements). One step on the undo stack.
   */
  applyText(module: string, text: string, head: Graph): Promise<Outcome> { return this.serial(() => this.applyTextNow(module, text, head)); }
  private async applyTextNow(module: string, text: string, head: Graph): Promise<Outcome> {
    const checked = await this.svc.checkText(module, text);
    if (!checked.ok || !checked.patch) { this.#diagnostics = checked.diagnostics; return { ok: false, error: checked.diagnostics[0]?.message ?? "the engine rejects this text" }; }
    const parsed = Graph.fromSnapshot(head.toSnapshot());
    const r = parsed.apply(checked.patch);
    if (!r.ok) return { ok: false, error: "the checked patch does not apply to the catalog head" };
    const change = diffGraphs(this.#graph, parsed);
    // the edited module is replaced by what its text says. The modules the text affects (their import pins are rewritten) are not: `parsed`
    // comes from the committed catalog, so everything the draft added there (the graphs and bindings of a new projection live in the space
    // module) would read as removed. Of those modules only the check patch's own edits are taken, rebased on the draft's current state.
    const touched = new Set([module, ...checked.affectedModules]);
    const own = (id: string) => moduleOfId(id) === module;
    const rels = [...change.relationships].filter(([id]) => own(id)).map(([id, c]): Edit => ({ kind: "relationship", id, before: c.before, after: c.after }));
    const ents = [...change.entities].filter(([id]) => own(id)).map(([id, c]): Edit => ({ kind: "entity", id, before: c.before, after: c.after }));
    for (const e of checked.patch.edits) {
      if (e.kind !== "entity" && e.kind !== "relationship") continue;
      if (own(e.id) || !touched.has(moduleOfId(e.id))) continue;
      const before = e.kind === "entity" ? this.#graph.entity(e.id) ?? null : this.#graph.rel(e.id) ?? null;
      if (!before && !e.after) continue;
      (e.kind === "entity" ? ents : rels).push({ ...e, before } as Edit);
    }
    const gone = (e: Edit) => (e.kind === "entity" || e.kind === "relationship") && e.after === null;
    const edits: Edit[] = [...rels.filter(gone), ...ents.filter(gone), ...ents.filter((e) => !gone(e)), ...rels.filter((e) => !gone(e))];
    return edits.length ? this.applyNow(edits, "edit text") : { ok: false, error: "the text equals the draft" };
  }
}
