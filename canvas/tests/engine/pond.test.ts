// @ts-expect-error the Canvas test project has no Node typings
import { execFileSync } from "node:child_process";
// @ts-expect-error as above
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
// @ts-expect-error as above
import { tmpdir } from "node:os";
// @ts-expect-error as above
import { join } from "node:path";
// @ts-expect-error as above
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { backwater, meals } from "../../../engine/examples/rattle/pond";
import { answer, difference } from "../../examples/rattle/oracle";
import { advance, morning, observe, setInlet, stepsPerSecond } from "../../examples/rattle/pond/ecosystem";
import { printGkql, readGkql } from "../../src/editor/gkql";
import { EditorService } from "../../src/editor/service";
import { EditorSession } from "../../src/editor/session";
import { serveEngine } from "./global-setup";

const chain = Array.from({ length: 10 }, (_, i) => "Species" + i);
const nine = chain.slice(1).map((food, i) => ({ hunter: chain[i], food }));

it.each([
  { name: "the pond and the open inlet", rows: meals, max: 3, count: 6, open: true },
  { name: "a shortcut in the backwater", rows: backwater, max: 3, count: 13, missing: "Species/Heron to Species/Algae" },
  { name: "two paths and a duplicate meal", rows: [...backwater, backwater[0]], max: 8, count: 14 },
  { name: "a missing meal", rows: meals.slice(0, 2), max: 8, count: 3 },
  { name: "eight links but no ninth link", rows: nine, max: 8, count: 44, extra: chain },
])("checks case 9 with $name", async ({ rows, max, count, missing, extra, open = false }) => {
  const directory = await mkdtemp(join(tmpdir(), "sattle-pond-"));
  let host: Awaited<ReturnType<typeof serveEngine>> | undefined;
  try {
    const prepare = fileURLToPath(new URL("../../../engine/examples/rattle/prepare.mjs", import.meta.url));
    execFileSync("node", [prepare, directory, "--pond"]);
    const capture = join(directory, "capture"), path = join(capture, "facts.ndjson");
    const [start, ...animals] = (await readFile(path, "utf8") as string).trim().split("\n");
    if (extra) {
      const record = JSON.parse(animals[0]);
      for (const tag of extra) {
        const key = "Animal/" + tag, values = { ...record.payload.values, tag, groupTag: tag };
        animals.push(JSON.stringify({ ...record, key, payload: { key, values }, meta: null }));
      }
      await writeFile(path, [start, ...animals].join("\n") + "\n");
    }
    const expected = answer(9, [
      ...animals.map(row => JSON.parse(row).payload.values),
      ...rows.map(({ hunter, food }) => ({ kind: "Eats", tag: hunter + "/" + food, leftTag: hunter, rightTag: food })),
    ]);
    host = await serveEngine([capture, "--defs", join(directory, "definitions"), "--space", "rattle", "--lateness", "0s"]);
    const draft = await EditorSession.open(new EditorService(host.url));
    const pond = morning();
    setInlet(pond, open);
    for (const [file, id, field, edit] of [
      ["rattle.habitat.gkql.json", "meals", "values", { rows }],
      ["rattle.habitat.gkql.json", "samples", "values", { rows: observe(pond) }],
      ["rattle.case9.gkql.json", "food", "traverse", { max }],
    ] as const) {
      const program = readGkql(draft.texts[file]);
      const verb = program.verbs.find(v => v.id === id)!;
      verb[field] = { ...verb[field] as object, ...edit };
      expect(await draft.storeText(file, printGkql(program))).toMatchObject({ ok: true, applied: { ok: true } });
    }
    const result = await draft.preview({ graphs: ["habitat", "case9"], include: ["snapshots"] });
    expect(result.scope.complete).toBe(true);
    expect(result.graphs.some(g => g.truncated)).toBe(false);
    const habitat = result.graphs.find(g => g.id === "habitat")!.snapshot!;
    for (const [tag, amount] of [["Inlet", open ? "100" : "0"], ["Nutrients", open ? "152" : "48"]]) {
      expect(habitat.entities).toContainEqual(expect.objectContaining({
        type: "Reading", props: { tag: { kind: "text", value: tag }, amount: { kind: "integer", value: amount }, tick: { kind: "integer", value: "0" } },
      }));
    }
    const web = result.graphs.find(g => g.id === "case9")!.snapshot!;
    expect(web.relationships).toHaveLength(count);
    if (missing) expect(await difference(expected, web)).toBe("Missing DependsOn " + missing);
    expect(await difference(expected.filter(row => row.tag !== missing), web)).toBeNull();
    await draft.discard();
  } finally {
    await host?.stop();
    await rm(directory, { recursive: true, force: true });
  }
}, 120_000);

it("replays the inlet change with one and three ticks per frame and compares the heron's actions", () => {
  const open = morning(), replay = morning(), closed = morning();
  setInlet(open, true);
  setInlet(replay, true);
  for (let tick = 0; tick < 45 * stepsPerSecond; tick += 3) {
    for (let frame = 0; frame < 3; frame++) advance(open, 1);
    advance(replay, 3);
    advance(closed, 3);
  }
  expect(replay).toEqual(open);
  expect(open.algae).toBeGreaterThan(closed.algae);
  expect(open.plankton).toBeGreaterThan(closed.plankton);
  expect(open.heron.attempts).toBeGreaterThan(closed.heron.attempts);
  expect(open.fish.length).toBeLessThan(closed.fish.length);
});
