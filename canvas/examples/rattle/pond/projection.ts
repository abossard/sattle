import { backwater, meals } from "../../../../engine/examples/rattle/pond";
import { EditorService, type Preview } from "../../../src/editor/service";
import { readGkql, printGkql } from "../../../src/editor/gkql";
import type { Snapshot } from "../../../src/core/model";
import { answer, difference } from "../oracle";
import { observe, type Pond } from "./ecosystem";

export const file = { projection: "rattle.case9", file: "rattle.case9.gkql.json", language: "gkql" };
const habitatFile = "rattle.habitat.gkql.json";
const snapshot = (pv: Preview, id: string): Snapshot => {
  const graph = pv.graphs.find(g => g.id === id);
  if (!pv.scope.complete || !graph?.snapshot || graph.truncated) throw new Error("The engine returned an incomplete observation.");
  return graph.snapshot;
};

function interpret(view: Preview) {
  const water = snapshot(view, "habitat");
  const web = snapshot(view, "case9");
  const readings: Record<string, number> = {};
  let tick = 0;
  for (const e of water.entities) {
    const { tag, amount, tick: time } = e.props;
    if (e.type === "Reading" && tag?.kind === "text" && amount?.kind === "integer" && time?.kind === "integer") {
      readings[tag.value] = Number(amount.value);
      tick = Number(time.value);
    }
  }
  const edges = (s: Snapshot, label: string) => {
    const tags = new Map<string, string>();
    for (const { id, props } of s.entities) if (props.tag?.kind === "text") tags.set(id, props.tag.value);
    return s.relationships.filter(r => r.type === label)
      .map(r => ({ hunter: tags.get(r.source)!, food: tags.get(r.target)! }));
  };
  if (!Number.isFinite(readings.Nutrients)) throw new Error("The draft has no nutrient reading.");
  return { tick, readings, meals: edges(water, "Eats"), links: edges(web, "DependsOn"), web };
}

export type Survey = ReturnType<typeof interpret>;

export async function checkFood(survey: Survey) {
  const facts = survey.web.entities.map(e => e.props.tag).filter(t => t?.kind === "text");
  const species = [...new Set(backwater.flatMap(m => [m.hunter, m.food]))];
  const expected = answer(9, [
    ...species.map(groupTag => ({ kind: "Animal", tag: groupTag, groupTag })),
    ...survey.meals.map(({ hunter, food }) => ({ kind: "Eats", tag: hunter + "/" + food, leftTag: hunter, rightTag: food })),
  ]);
  const issue = await difference(expected, survey.web);
  return { issue, species: facts.length, dependencies: expected.filter(e => e.source).length };
}

export async function openStudy() {
  const port = new EditorService("/engine");
  const [habitatText, original] = await Promise.all([port.definitionText(habitatFile), port.definitionText(file.file)]);
  const habitat = readGkql(habitatText);
  const readRule = (source: string) => {
    const program = readGkql(source);
    const paths = program.verbs.filter(v => v.verb === "traverse" && (v.traverse as { edge?: string })?.edge === "Eats");
    const food = paths.length === 1 ? paths[0] : undefined;
    return { source, program, food, range: food?.traverse as { min: number; max: number } | undefined };
  };
  let current = readRule(original);
  const draft = await port.createDraft();
  let revision = draft.revision;
  let queue = Promise.resolve();
  const serial = <T,>(action: () => Promise<T>) => {
    const pending = queue.then(action);
    queue = pending.then(() => {}, () => {});
    return pending;
  };
  const store = async (path: string, source: string) => {
    const result = await port.setDraftText(draft.draft, path, source, revision);
    revision = result.revision;
    if (!result.ok) throw new Error(result.diagnostics[0]?.message || "Check the projection.");
  };
  const measure = async (samples: ReturnType<typeof observe>, challenge: boolean) => {
    const values = { meals: challenge ? backwater : meals, samples };
    const verbs = habitat.verbs.map(v => v.id === "meals" || v.id === "samples"
      ? { ...v, values: { ...v.values as object, rows: values[v.id] } } : v);
    await store(habitatFile, printGkql({ ...habitat, verbs }));
    const pv = await port.preview(draft.draft, { graphs: ["habitat", "case9"], include: ["snapshots", "counts"] });
    return interpret(pv);
  };
  return {
    port, draft: draft.draft,
    get source() { return current.source; },
    original,
    get depth() { return current.range?.max; },
    get minimum() { return Math.max(1, current.range?.min ?? 1); },
    async sample(pond: Pond, challenge: boolean, rule?: number | string) {
      const rows = observe(pond);
      return serial(async () => {
        if (rule === undefined) return measure(rows, challenge);
        let source: string;
        if (typeof rule === "number") {
          const { program, food, range } = current;
          if (!food || !range) throw new Error("Select the path length in the editor.");
          const verbs = program.verbs.map(v => v === food ? { ...v, traverse: { ...range, max: rule } } : v);
          source = printGkql({ ...program, verbs });
        } else source = rule;
        try {
          await store(file.file, source);
          const next = readRule(source);
          const survey = await measure(rows, challenge);
          current = next;
          return survey;
        } catch (error) {
          await store(file.file, current.source);
          throw error;
        }
      });
    },
    trace: (rowLimit: string) => serial(() => port.preview(draft.draft, { graphs: ["case9"], include: ["rows", "counts"], rowLimit })),
    discard: () => serial(() => port.discard(draft.draft)),
  };
}
export type Study = Awaited<ReturnType<typeof openStudy>>;
