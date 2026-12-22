// Uses the site as a visitor does: node site/tests/visitor.mjs <address> [width] [height] [light|dark] [folder for pictures]
// Playwright and Chrome are necessary. NODE_PATH gives the folder that contains Playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import * as P from "../puzzles.js";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [address, w = 1280, h = 860, theme = "light", out] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }), problems = [], t0 = Date.now();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, colorScheme: theme });
page.setDefaultTimeout(8000);
page.on("pageerror", e => problems.push(e.message)); page.on("console", m => m.type() === "error" && !m.text().includes("404") && problems.push(m.text()));
const text = q => page.locator(q).innerText(), shot = n => out && page.screenshot({ path: `${out}/${n}.png`, fullPage: true }), ok = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ok ${s}`);
const has = async (q, t) => assert.match(await text(q), t instanceof RegExp ? t : new RegExp(t), q);
await page.goto(address, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForSelector("#games button", { state: "attached", timeout: 30000 });

await shot("start"); await page.locator("#hero [data-tag=tv] .halo").click(); await has("#hero .answer", /TV: No power[\s\S]*TV and Power strip. No path reaches the source[\s\S]*Power strip gets power from Power strip. This is a circle/);
await page.locator("#hero [data-rec=r8]").click(); await page.locator("#hero [data-tag=tv] .halo").click(); await has("#hero .answer", /TV: Has power[\s\S]*note 8/); await has("#hero .said", /Note 8 is valid again.*calculated 5 of 1,102 things again/); await has("#hero .cost", /25 rows[\s\S]*3,\d{3} rows/);
await page.locator("#hero [data-rec=r8]").click(); ok("repair the TV");
await page.click('nav a[href="#explore"]'); await page.locator("#bench [data-tag=tv] .halo").click(); await has("#bench .answer", /TV: No power[\s\S]*No path reaches the source/);
await page.locator("#bench [data-sensor=cat]").click(); await has("#bench .answer", /TV: Unknown[\s\S]*cat lies on the plug/i); await shot("explore-cat");
await page.selectOption("#size", "1000"); await page.locator("#bench [data-skin=cloud]").click(); await has("#bench .answer", /Web app: Unknown/); await has("#bench .agree", /same results/);
await page.locator("#bench [data-note=r4]").click(); await has("#bench .cost", /Recalculation\s*3\d,\d{3} rows/); await shot("explore-cloud"); await page.locator("#bench [data-skin=home]").click();
await page.locator("#at").focus(); await page.keyboard.press("Home"); await has("#bench .said", /after 0 of 4 changes/); await has("#bench .answer", /TV: No power/);
await page.click("#bench [data-do=now]"); for (let i = 0; i < 3; i++) await page.click("#bench [data-do=undo]"); await has("#bench .answer", /TV: Has power/); await page.click("#bench [data-do=undo]"); await has("#bench .answer", /TV: No power/);
await page.selectOption("#addFrom", "pad"); await page.selectOption("#addTo", "strip"); await page.click("#bench .add button"); await has("#bench .said", /New note: Charging pad gets power from Power strip/); await has("#bench .agree", /same results/); await shot("explore-circle");
await page.uncheck("#gaps"); await page.click("#bench summary"); await page.waitForFunction(() => document.querySelector("#gkql").textContent.includes("fixpoint"));
await page.click("#bench [data-do=reset]"); await page.click("#bench [data-note=r8]"); await page.locator("#at").focus(); await page.keyboard.press("Home"); await page.click("#bench [data-note=r8]"); await has("#bench .said", /Note 8 is valid again/); await page.locator("#bench [data-sensor=cat]").focus(); await page.keyboard.press("Enter"); assert.equal(await page.evaluate(() => document.activeElement.dataset.sensor), "cat", "the focus stays"); await page.click("#bench [data-do=reset]"); ok("workspace");

const G = "#games ", go = a => page.click(`${G}[data-a=${a}]`), side = t => has(G + ".side", t), open = async id => { await page.evaluate(id => { location.hash = "play-" + id; }, id); await page.waitForFunction(id => document.querySelector(`#games [data-open=${id}][aria-pressed=true]`), id); };
await open("dark");
for (const i of P.waves.keys()) { for (const tag of P.waveAnswer(i)) await page.click(`${G}[data-tag=${tag}] .halo`); await go("check"); await side(/Correct/); if (i === 2) await shot("game-dark"); if (i < 4) await go("next"); } ok("what goes dark");
await open("phone");
for (const [i, c] of P.cuts.entries()) { for (const t of P.fewest(c).found.at(-1)) await page.click(t === "cat" ? `${G}[data-sensor=cat]` : `${G}[data-rec=${t}]`); await side(/A smaller number is not possible/); if (i === 1) await shot("game-phone"); await go("next"); } ok("turn off the phone");
await open("worlds");
for (const [i, x] of P.worlds.entries()) { const n = x.tools.findIndex(P.splits); n < 0 ? await go("none") : await page.click(`${G}[data-tool="${n}"]`); await side(/Correct/); if (i === 0) await shot("game-worlds"); await go("next"); } ok("the fridge light");
await open("freezer");
const set = async (id, v) => { await page.locator("#" + id).focus(); await page.keyboard.press("Home"); for (let i = 0; i < v; i++) await page.keyboard.press("ArrowRight"); };
await set("about", 8); await set("learned", 8); await side(/Correct/); await go("next"); await set("learned", 14); await side(/Correct/); await shot("game-freezer"); await go("next"); await set("learned", 16); await set("about", 9); await side(/Correct/);
await go("again"); const bar = await page.locator("#about").boundingBox(); await page.mouse.move(bar.x + 8, bar.y + 22); await page.mouse.down(); await page.mouse.move(bar.x + bar.width - 8, bar.y + 22, { steps: 9 }); await page.mouse.up(); assert.equal(await page.inputValue("#about"), "12", "a drag continues"); ok("the ice cream");
await open("fuse");
for (const h of P.houses.keys()) { for (const test of [[0, 1], [0, 2]]) { for (const f of test) await page.click(`${G}[data-fuse="${f}"]`); await go("shout"); } await side(/Only one solution/); for (const [f, r] of P.houses[h].entries()) await page.click(`${G}[data-room="${f}:${r}"]`); await go("check"); await side(/Correct, with two shouts/); if (!h) await shot("game-fuse"); if (h < 2) await go("next"); } ok("is it off now");
await open("bob");
await page.click(G + "[data-card=lights]"); await page.click(G + "[data-card=red]"); await go("day"); await side(/list is wrong/); await shot("game-bob"); await go("again");
await page.click(G + "[data-card=lights]"); await go("day"); await page.click(G + "[data-card=red]"); await go("day"); await side(/list is correct/); await page.click(G + "[data-card=lights]"); await page.click(G + "[data-card=red]"); await go("day"); assert.equal(await page.locator(G + ".stars .got").count(), 3); ok("the list of Bob");
await open("circle");
for (const x of ["lamp:A", "A:B", "B:A"]) await page.click(`${G}[data-put="${x}"]`); await side(/Each plug is in, and everything is dark/); await shot("game-circle");
assert.equal((await text(G + ".gamelist")).match(/solved/g).length, 7); ok("all seven games are solved");

await page.click('nav a[href="#check"]'); await page.click("[data-run]"); await page.waitForSelector("#live .result", { timeout: 25000 }); assert.equal(await page.locator("#live .result.good").count(), 2); await shot("check"); ok("2,000 histories without a difference");
await page.check("#faultPath"); await page.check("#faultJoin"); await page.click("[data-run]"); await page.waitForSelector("#live .result.bad", { timeout: 25000 }); assert.equal(await page.locator("#live .result.bad").count(), 2); await has("#live .checks", /shortest history[\s\S]*Both rows are new/); await shot("check-fault"); ok("both planted faults are found");
await page.reload({ waitUntil: "domcontentloaded" }); await page.click('nav a[href="#play"]'); assert.equal((await text(G + ".gamelist")).match(/solved/g).length, 7); ok("solved games stay after a reload");
for (const v of ["start", "plan"]) { await page.click(`a[href="#${v}"]`); await shot(v); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, v); } ok("all views fit the screen"); await page.click('a[href="#start"]'); await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(80); await page.click('#spine a[href="#play-dark"]'); await page.goBack(); await page.waitForTimeout(120); assert.ok(await page.evaluate(() => scrollY) > 500, "back returns to the same place"); ok("back returns to the same place");
assert.deepEqual(problems, []); console.log("no page errors"); await browser.close();
