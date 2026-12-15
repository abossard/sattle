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
  const tags = new Map<string, string>();
  const readings: Record<string, number> = {};
  let tick = 0;
  for (const e of [...water.entities, ...web.entities]) {
    const { tag, amount, tick: time } = e.props;
    if (tag?.kind !== "text") continue;
    tags.set(e.id, tag.value);
    if (e.type === "Reading" && amount.kind === "integer" && time.kind === "integer") {
      readings[tag.value] = Number(amount.value);
      tick = Number(time.value);
    }
  }
  const edges = (s: Snapshot, label: string) => s.relationships.filter(r => r.type === label)
    .map(r => ({ hunter: tags.get(r.source)!, food: tags.get(r.target)! }));
  if (readings.Inlet === undefined) throw new Error("The draft has no inlet reading.");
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
  const draft = await port.createDraft();
  let revision = draft.revision, text = original;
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
    get source() { return text; },
    get depth() { return (readGkql(text).verbs.find(v => v.id === "food")?.traverse as { max?: number })?.max; },
    async sample(pond: Pond, challenge: boolean, rule?: number | string) {
      const rows = observe(pond);
      return serial(async () => {
        if (rule === undefined) return measure(rows, challenge);
        let source: string;
        if (typeof rule === "number") {
          const program = readGkql(original);
          const food = program.verbs.find(v => v.id === "food")!;
          food.traverse = { ...food.traverse as object, max: rule };
          source = printGkql(program);
        } else source = rule;
        try {
          await store(file.file, source);
          const survey = await measure(rows, challenge);
          text = source;
          return survey;
        } catch (error) {
          await store(file.file, text);
          throw error;
        }
      });
    },
    trace: (rowLimit: string) => serial(() => port.preview(draft.draft, { graphs: ["case9"], include: ["rows", "counts"], rowLimit })),
    discard: () => serial(() => port.discard(draft.draft)),
  };
}
export type Study = Awaited<ReturnType<typeof openStudy>>;
