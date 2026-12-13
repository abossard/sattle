import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [capture, definitions, engine, work, windowCount = "4"] = process.argv.slice(2);
const programFile = "tutorial.signals.gkql.json";
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const program = readJson(join(definitions, programFile));
const { columns: rule } = program.verbs.find(({ id }) => id === "cpuStatePolicy");
const { series } = program.verbs.find(({ verb }) => verb === "series");
const minutes = Number(series.lateness.match(/^(\d+)m$/)[1]);
const longer = Number(windowCount);
assert(Number.isSafeInteger(longer) && longer > rule.enterAfter.lit, `Choose a whole number above ${rule.enterAfter.lit}.`);

const samples = readFileSync(join(capture, "azure-metrics/aks.ndjson"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
let streak = 0;
const crossing = samples.find((row) => {
  const point = row.payload.value[0].timeseries[0].data[0];
  streak = point.average >= rule.above.lit ? streak + 1 : 0;
  return streak === rule.enterAfter.lit;
});
assert(crossing, "The captured CPU values must cross the baseline threshold.");
const measured = Date.parse(crossing.payload.value[0].timeseries[0].data[0].timeStamp);
const deadline = measured + (1 + minutes) * 60000;
const checkpoint = samples.find(row => Date.parse(row.capturedAt) >= deadline);
assert(checkpoint, "The capture ends before the decision.");

const modified = join(work, "definitions");
cpSync(definitions, modified, { recursive: true });
const text = readFileSync(join(definitions, programFile), "utf8");
const edited = text.replace(/("enterAfter"\s*:\s*\{\s*"lit"\s*:\s*)\d+/, (_, prefix) => prefix + longer);
rule.enterAfter.lit = longer;
assert.deepEqual(JSON.parse(edited), program);
const baselineCount = readJson(join(definitions, programFile)).verbs.find(v => v.id === "cpuStatePolicy").columns.enterAfter.lit;
writeFileSync(join(modified, programFile), edited);

function replay(label, defs) {
  const out = join(work, label);
  const checked = spawnSync("dotnet", [engine, "check", "--defs", defs, "--plan"], { encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  const result = spawnSync("dotnet", [engine, "replay", join(capture, "records"), "--no-flush", "--defs", defs, "--space", "azureTutorial",
    "--lateness", "0s", "--until", checkpoint.capturedAt, "--out", out], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /rejected records: 0 /);
  const { extent } = readJson(join(out, "signals.final.snapshot.json"));
  const prop = (node, key) => node.properties.find((entry) => entry.property.value.split(".").at(-1) === key)?.value.value;
  const signal = extent.entities.find((node) => prop(node, "armId") === checkpoint.meta.resourceId.toLowerCase());
  assert(signal, "The monitored AKS cluster has a CPU state.");
  return prop(signal, "state");
}

const baseline = replay("baseline", definitions);
const changed = replay("longer", modified);
assert.equal(baseline, "Degraded");
assert.equal(changed, "Healthy");
console.log(`Same capture at ${checkpoint.capturedAt}`);
console.log(`${baselineCount} high windows → ${baseline}`);
console.log(`${longer} high windows → ${changed}`);
