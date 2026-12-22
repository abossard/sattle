import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { text } from "./exercise.mjs";

const engine = resolve(import.meta.dirname, "../../..");
const cli = join(engine, "src/Sattle.Cli/bin/Release/net11.0/sattle.dll");
const out = resolve(engine, "../out");

function recording(cuts) {
  const heartbeat = { source: "records:ClockRow", key: "start", payload: {} };
  const lines = [JSON.stringify({ v: 1, capturedAt: "2026-01-01T00:00:00Z", ...heartbeat })];
  for (const [tick, { time, records }] of cuts.entries()) {
    const group = records.map(({ source, key, values }) => ({
      source: "records:" + source, key, payload: values ? { key, values } : { key, deleted: true },
    }));
    if (!group.length) group.push({ ...heartbeat, key: "wait" + tick });
    group.push({ source: "records:ClockRow", key: "clock", payload: { key: "clock", values: { tick } } });
    for (const [index, row] of group.entries()) lines.push(JSON.stringify({
      v: 1, capturedAt: time, ...row, meta: { receiptGroup: "stage" + tick, index, size: group.length },
    }));
  }
  return lines.join("\n") + "\n";
}

function problem({ diagnostics = [], message }) {
  const first = diagnostics.find(d => d.severity === "error");
  const name = first?.file?.match(/^rattle\.(.+)\.gkql\.json$/)?.[1];
  const where = name ? "In " + name + ", " : "";
  const detail = first?.message ?? message ?? "Check the draft.";
  const missing = detail.match(/nodes (\w+) must set required property (\w+)/);
  const issue = missing ? "give each " + missing[1] + " a value for " + missing[2] + "."
    : detail.includes("open JSON object or array") ? "close the open brace or bracket on line " + (first?.line ?? 1) + "."
    : detail.includes("BytePositionInLine") ? "check the JSON on line " + (first?.line ?? 1) + ". Look for a missing comma, quote or bracket."
    : detail.includes("an ingestion projection cannot be forward") ? "give each output that reads source rows a rule name."
    : detail.includes("the rows have no column ''") ? "select a column for each empty field."
    : detail;
  const display = where + issue;
  return Object.assign(new Error(display[0].toUpperCase() + display.slice(1)), { diagnostics });
}

export async function openEngine({ module, programs, cuts }, durable = false) {
  await mkdir(out, { recursive: true });
  const folder = await mkdtemp(join(out, "rattle-"));
  const capture = join(folder, "capture"), defs = join(folder, "definitions");
  const storage = durable ? ["--store", "sqlite=" + join(folder, "journal.sqlite")] : [];
  const token = randomBytes(32).toString("hex");
  const file = name => module.module + "." + name + ".gkql.json";
  let url, stop, run, groups, latest, draft, check, previous;

  async function call(path, body, method = body === undefined ? "GET" : "POST") {
    const reply = await fetch(url + path, {
      method, headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify(body), redirect: "error",
    });
    const result = await reply.json();
    if (!reply.ok) throw problem(result.error ?? result);
    return result;
  }

  async function openDraft() {
    const history = await call("/evidence");
    run = history.run;
    latest = history.cuts.at(-1);
    groups = history.cuts.filter(c => c.input === "Group");
    if (!history.complete || groups.length !== cuts.length || groups.some((c, i) => c.logicalTime !== cuts[i].time)
      || history.cuts.some(c => c.input === "Loss" || c.partialWindows.length))
      throw new Error("The engine did not receive the complete exercise history.");
    draft = await call("/drafts", {});
    check = await call("/drafts/" + draft.draft + "/check", {});
  }

  async function start(restart) {
    const input = restart ? [] : [capture, "--defs", defs, "--space", module.space.name,
      "--advance-every", "60s", "--lateness", "0s", "--no-flush"];
    const child = spawn("dotnet", [cli, "serve", ...input, ...storage, "--port", "0"], {
      cwd: folder, env: { ...process.env, SATTLE_SERVER_TOKEN: token }, stdio: ["ignore", "pipe", "pipe"],
    });
    const closed = new Promise(done => child.once("close", done));
    const kill = () => child.kill();
    process.once("exit", kill);
    stop = async () => {
      kill();
      await closed;
      process.off("exit", kill);
    };
    url = await new Promise((ready, reject) => {
      let output = "";
      const timer = setTimeout(() => reject(new Error("The engine did not start in 180 seconds.")), 180_000);
      const read = data => {
        output += data;
        const address = /serving (http:\/\/127\.0\.0\.1:\d+)/.exec(output)?.[1];
        if (address && output.includes(restart ? "restored from" : "replay finished")) {
          clearTimeout(timer);
          ready(address);
        }
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      child.once("error", reject);
      child.once("close", () => {
        clearTimeout(timer);
        reject(new Error("The exercise engine stopped. " + output.trim()));
      });
    });
    await openDraft();
  }

  async function store(texts) {
    for (const [name, source] of Object.entries(texts)) {
      if (typeof source !== "string" || (name !== "model" && !Object.hasOwn(programs, name)))
        throw new Error("Select an exercise document and supply its text.");
      const document = name === "model" ? module.module : file(name);
      if (check.modules[document]?.text === source) continue;
      check = await call("/drafts/" + draft.draft + "/text/" + encodeURIComponent(document),
        { text: source, expectedRevision: check.revision }, "PUT");
    }
    if (!check.ok) throw problem(check);
    return check;
  }

  async function replay(cut, rowLimit, compare, selected) {
    if (!cut) throw new Error("Select a recorded time.");
    const include = ["snapshots", "counts"];
    if (rowLimit > 0) include.push("rows", "writes");
    if (compare) include.push("diff");
    const view = await call("/drafts/" + draft.draft + "/preview", {
      scope: { run, cut: cut.cut }, graphs: selected, include, limit: "20000", rowLimit: String(rowLimit),
    });
    const { scope, graphs } = view;
    if (!scope.complete || scope.run !== run || scope.cut !== cut.cut || scope.rows !== cut.rows
      || scope.logicalTime !== cut.logicalTime || !graphs.length
      || (selected && selected.some(name => !graphs.some(g => g.id === name)))
      || graphs.some(g => !g.snapshot || !g.digest || g.truncated || (compare && !g.diff)
        || (rowLimit > 0 && (!g.operators || !g.writes || !g.lineage))))
      throw new Error("The engine returned an incomplete result. Check the selected time and graph size.");
    return view;
  }
  async function history(graphs) {
    const end = groups.at(-1);
    const view = await call("/drafts/" + draft.draft + "/preview", {
      scope: { run, cut: end.cut, cuts: groups.map(group => group.cut) }, graphs, include: ["history"], limit: "20000",
    });
    if (!view.scope.complete || view.scope.run !== run || view.scope.cut !== end.cut || view.history?.length !== groups.length ||
        view.history.some((frame, i) => frame.cut !== groups[i].cut || frame.rows !== groups[i].rows ||
          frame.logicalTime !== cuts[i].time || graphs.some(name => !frame.graphs.find(g => g.id === name)?.snapshot)))
      throw new Error("The engine returned an incomplete history. Check the selected graphs and times.");
    return view.history;
  }

  const compare = () => replay(latest, 0, true);

  async function published() {
    const health = await call("/health");
    const release = (await call("/releases?module=" + encodeURIComponent(module.module))).at(-1);
    const graphs = Object.fromEntries(health.graphs.filter(g => g.name !== "catalog").map(g => [g.name, g.digest]));
    return { release: release.digest, catalogRevision: health.catalogRevision, graphs, state: health.digest };
  }
  const receipt = ({ release, catalogRevision, graphs }) => ({ release, catalogRevision, graphs: Object.keys(graphs) });

  async function commit() {
    if (!Object.values(check.modules).some(m => m.changed)) throw new Error("Change the rule before you publish it.");
    const { graphs } = await compare();
    const expected = Object.fromEntries(graphs.map(g => [g.id, g.digest]));
    const expectedCatalogRevision = draft.baseRevision;
    const result = await call("/drafts/" + draft.draft + "/commit", { expectedCatalogRevision });
    await openDraft();
    if (result.catalogRevision === expectedCatalogRevision) throw new Error("Change the rule before you publish it.");
    const after = await published();
    if (result.catalogRevision !== after.catalogRevision || !isDeepStrictEqual(after.graphs, expected))
      throw new Error("The published graphs differ from the draft.");
    return after;
  }

  async function close() {
    await stop?.();
    await rm(folder, { recursive: true, force: true });
  }

  try {
    await mkdir(capture);
    await mkdir(defs);
    await writeFile(join(capture, "records.ndjson"), recording(cuts));
    await writeFile(join(defs, file("module")), text(module));
    for (const [name, program] of Object.entries(programs))
      await writeFile(join(defs, file(name)), typeof program === "string" ? program : text(program));
    await start(false);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    store, history, preview: (index, rowLimit = 0, graphs) => replay(groups[index], rowLimit, false, graphs), compare, close,
    async publish() {
      const before = await published();
      const after = await commit();
      previous = before;
      return receipt(after);
    },
    async restart() {
      if (!durable) throw new Error("Open the exercise with a durable store before you restart.");
      const before = await published();
      const oldRun = run;
      await stop();
      await start(true);
      const after = await published();
      if (oldRun === run || !isDeepStrictEqual(after, before)) throw new Error("The restart did not reproduce the published release.");
      return receipt(after);
    },
    async restore() {
      if (!previous) throw new Error("Publish a change before you restore the previous release.");
      check = await call("/drafts/" + draft.draft + "/restore", { digest: previous.release });
      if (!check.ok) throw problem(check);
      const after = await commit();
      if (after.release !== previous.release || after.state !== previous.state || !isDeepStrictEqual(after.graphs, previous.graphs))
        throw new Error("The restored graphs differ from the previous release.");
      previous = undefined;
      return receipt(after);
    },
  };
}
