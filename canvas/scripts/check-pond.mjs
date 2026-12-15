import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const output = process.argv[2];
mkdirSync(output, { recursive: true });
const url = process.argv[3] ?? "http://127.0.0.1:5391/pond.html";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 } });
  const problems = [];
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", m => { if (m.type() === "error") problems.push(m.text()); });
  const by = (role, name) => page.getByRole(role, { name, exact: true });
  const press = name => by("button", name).click();
  const wait = text => page.waitForFunction(t => document.body.innerText.includes(t), text);
  const record = name => page.screenshot({ path: join(output, name + ".png") });
  const elapsed = async seconds => page.evaluate(s => new Promise(resolve => {
    const frames = [];
    const next = now => {
      frames.push(now);
      if (now - frames[0] < s * 1000) requestAnimationFrame(next);
      else {
        const times = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
        resolve({ frames: times.length, median: times[Math.floor(times.length * .5)], p95: times[Math.floor(times.length * .95)] });
      }
    };
    requestAnimationFrame(next);
  }), seconds);
  await page.goto(url);
  await press("Pause");
  await record("surface");
  await press("Trace the food web");
  await wait("Sattle ·");
  await press("Check the rule");
  await wait("missed the link");
  await record("first-attempt");
  const start = Date.now();
  for (const n of [2, 3]) {
    await press("Follow one more link");
    await page.waitForFunction(k => document.querySelector("output")?.value === String(k), n);
  }
  console.log("Milliseconds per rule change", (Date.now() - start) / 2);
  await press("Check the rule");
  await wait("All 6 food links");
  await press("Follow this path in the pond");
  for (const name of ["Heron", "Minnow", "Daphnia", "Algae"]) {
    if (name !== "Heron") await press("Next stop");
    await by("button", name).and(page.locator('[aria-current="step"]')).waitFor();
    await elapsed(3.4);
    await record(name);
  }
  await press("Back to the rule");
  await press("Try the backwater");
  await page.locator("aside select").selectOption("4");
  await press("Check the rule");
  await wait("missed the link");
  await press("Follow one more link");
  await press("Check the rule");
  await wait("All 14 food links");
  await record("backwater");
  await press("Edit and debug the rule");
  await by("tab", "Debug").click();
  await wait("Step 1 of 4");
  await press("Next step");
  await page.getByLabel("Breakpoint").check({ force: true });
  await press("Restart");
  await press("Continue");
  await wait("Step 2 of 4");
  await record("debugger");
  await press("Back to the pond");
  await press("Return to the pond");
  await wait("Follow a meal");
  await press("Experiment");
  await press("More algae");
  await press("Open the inlet");
  await wait("Two mornings");
  await press("Journal");
  await wait("No reading");
  await record("missing");
  await press("Resume");
  await wait("counts disagree");
  await press("Pause");
  await record("conflict");
  await press("Experiment");
  for (let i = 0; i < 3; i++) await press("Advance 15 seconds");
  await press("Inlet closed");
  const rows = await page.locator("tbody tr").allTextContents();
  assert(Number(await page.locator(".series tr").last().locator("td").first().innerText()) > 0);
  await press("Inlet open");
  const before = await page.locator(".series").innerText();
  await press("Watch the last strike");
  await by("slider", "Strike frame").waitFor();
  await elapsed(3.2);
  await press("Play strike");
  await wait("11 / 34");
  await press("Pause strike");
  await record("strike");
  await press("See underwater");
  await elapsed(.2);
  await record("strike-below");
  await press("See from above");
  await press("End review");
  assert.equal(await page.locator(".series").innerText(), before);
  await press("Replay");
  await wait("00:00 elapsed");
  await record("replay");
  await press("Close guide");
  await press("Surface");
  await press("Resume");
  await elapsed(3.3);
  const surface = await elapsed(3);
  await page.evaluate(() => {
    const chunks = [];
    const stream = document.querySelector("canvas").captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    window.finish = () => new Promise(resolve => {
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(new Blob(chunks));
      };
      recorder.stop();
    });
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.start();
  });
  for (const view of ["Underwater", "Skylight", "Surface"]) {
    await press(view);
    await elapsed(3.8);
    await record(view.toLowerCase());
  }
  const clip = Buffer.from(await page.evaluate(() => window.finish()), "base64");
  writeFileSync(join(output, "dive.webm"), clip);
  assert(clip.length > 10000);
  await press("Underwater");
  await elapsed(3.3);
  const below = await elapsed(3);
  await press("Hide controls");
  await page.keyboard.press("Escape");
  await press("Listen to pond");
  await press("Mute pond");
  await page.setViewportSize({ width: 390, height: 844 });
  await press("Heron");
  await elapsed(3.4);
  await record("portrait");
  await press("Trace the food web");
  await press("Check the rule");
  const feedback = page.locator(".outcome");
  await feedback.waitFor();
  assert(await feedback.evaluate(el => el.getBoundingClientRect().bottom <= el.parentElement.getBoundingClientRect().bottom + 1));
  await record("portrait-result");
  assert.deepEqual(problems, []);
  console.log(JSON.stringify({ surface, below, rows, problems }));
} finally {
  await browser.close();
}
