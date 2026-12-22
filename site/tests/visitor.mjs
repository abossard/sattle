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
await page.goto(address, { waitUntil: "domcontentloaded" }); await page.waitForSelector("#games button", { state: "attached", timeout: 30000 });

await page.locator("#hero [data-rec=r10]").click(); await page.locator("#hero [data-tag=kite]").click();
await has("#hero .said", /Record 10 withdrawn.*calculated 6 of 800 items again/); await has("#hero .answer", /Kite: Hungry/); await has("#hero .cost", /25 rows[\s\S]*2,795 rows/); await shot("start"); ok("withdraw record 10");
await page.click('nav a[href="#explore"]'); await has("#bench .answer", /Kite: Hungry[\s\S]*No path reaches the source/);
await page.locator("#bench [data-sensor=lens]").click(); await has("#bench .answer", /Kite: Unknown[\s\S]*lens camera is off/i); await shot("explore-gap");
await page.selectOption("#size", "1000"); await page.locator("#bench [data-skin=services]").click(); await has("#bench .answer", /Mobile app: Unknown/); await has("#bench .agree", /same results/);
await page.locator("#bench [data-rec=r7]").click(); await has("#bench .cost", /Recalculation\s*27,\d{3} rows/); await shot("explore-services");
await page.locator("#at").focus(); await page.keyboard.press("Home"); await has("#bench .said", /after 0 of 3 changes/); await has("#bench .answer", /Mobile app: Has data/);
await page.click("#bench [data-do=now]"); for (let i = 0; i < 3; i++) await page.click("#bench [data-do=undo]"); await has("#bench .answer", /Has data/);
await page.selectOption("#base", "minnow"); await has("#bench .answer", /Mobile app: Cut off/); await page.uncheck("#gaps"); await page.click("#bench summary"); await page.waitForFunction(() => document.querySelector("#gkql").textContent.includes("fixpoint")); 
await page.click("#bench [data-do=reset]"); await page.click("#bench .add button"); await has("#bench .said", /New record/); await has("#bench .agree", /same results/); await page.click("#bench [data-do=reset]"); await page.click("#bench [data-rec=r10]"); await page.locator("#at").focus(); await page.keyboard.press("Home"); await page.click("#bench [data-rec=r10]"); await has("#bench .said", /Record 10 withdrawn/); await page.locator("#bench [data-sensor=bank]").focus(); await page.keyboard.press("Enter"); assert.equal(await page.evaluate(() => document.activeElement.dataset.sensor), "bank", "the focus stays"); await page.click("#bench [data-do=reset]"); ok("workspace");

const G = "#games ", go = a => page.click(`${G}[data-a=${a}]`), side = t => has(G + ".side", t), open = async id => { await page.evaluate(id => { location.hash = "play-" + id; }, id); await page.waitForTimeout(60); };
await open("wave");
for (const i of P.waves.keys()) { for (const tag of P.waveAnswer(i)) await page.click(`${G}[data-tag=${tag}]`); await go("check"); await side(/Correct/); if (i === 2) await shot("game-wave"); if (i < 4) await go("next"); } ok("who gets a visit");
await open("cut");
for (const [i, c] of P.cuts.entries()) { for (const t of P.fewest(c).found.at(-1)) await page.click(P.board && ["bank", "deck", "lens"].includes(t) ? `${G}[data-sensor=${t}]` : `${G}[data-rec=${t}]`); await side(/A smaller number is not possible/); if (i === 2) await shot("game-cut"); await go("next"); } ok("starve the heron");
await open("worlds");
for (const [i, x] of P.worlds.entries()) { const n = x.tools.findIndex(P.splits); n < 0 ? await go("none") : await page.click(`${G}[data-tool="${n}"]`); await side(/Correct/); if (i === 4) await shot("game-worlds"); await go("next"); } ok("two worlds");
await open("board");
const set = async (id, v) => { await page.locator("#" + id).focus(); await page.keyboard.press("Home"); for (let i = 0; i < v; i++) await page.keyboard.press("ArrowRight"); };
await set("about", 10); await set("learned", 10); await side(/Correct/); await go("next"); await set("learned", 22); await side(/Correct/); await shot("game-board"); await go("next"); await set("learned", 30); await set("about", 6); await side(/Correct/); await go("again"); const bar = await page.locator("#about").boundingBox(); await page.mouse.move(bar.x + 8, bar.y + 22); await page.mouse.down(); await page.mouse.move(bar.x + bar.width - 8, bar.y + 22, { steps: 9 }); await page.mouse.up(); assert.equal(await page.inputValue("#about"), "15", "a drag continues"); ok("the 06:00 board");
await open("hares");
let at = { animals: 1, tags: 1 };
for (const i of P.hares.keys()) { const c = P.hareCount(i); for (const k of ["animals", "tags"]) for (; at[k] !== c[k]; at[k] += Math.sign(c[k] - at[k])) await page.click(`${G}[data-step="${k}:${Math.sign(c[k] - at[k])}"]`); await go("check"); await side(/Correct/); if (i === 1) await shot("game-hares"); if (i < 3) await go("next"); } ok("one hare or two");
await open("clerk");
await page.click(G + "[data-card=hare1]"); await page.click(G + "[data-card=reed1]"); await go("day"); await side(/list is wrong/); await shot("game-clerk"); await go("again");
await page.click(G + "[data-card=hare1]"); await go("day"); await page.click(G + "[data-card=reed1]"); await go("day"); await side(/list is correct/); await page.click(G + "[data-card=hare1]"); await page.click(G + "[data-card=reed1]"); await go("day"); assert.equal(await page.locator(G + ".stars .got").count(), 3);
await open("mail");
const send = async o => { for (const id of o) await page.click(`${G}[data-slip=${id}]`); };
await send(P.orders[0]); await go("clear"); await send(P.orders[1]); await go("never"); await side(/All 6 orders/); await page.click(G + "[data-key=book]"); await send(["s2", "s1", "s3"]); await side(/You changed the answer/); await shot("game-mail");
await open("rule"); await page.fill("#symbol", "<O>"); await page.keyboard.press("Enter"); await side(/refutes 1 of 3/); await page.fill("#symbol", "OO"); await page.keyboard.press("Enter"); await side(/refutes all three/); await shot("game-rule");
assert.equal((await text(G + ".gamelist")).match(/solved/g).length, 8); ok("all eight games are solved");

await page.click('nav a[href="#check"]'); await page.click("[data-run]"); await page.waitForSelector("#live .result", { timeout: 25000 }); assert.equal(await page.locator("#live .result.good").count(), 2); await shot("check"); ok("2,000 histories without a difference");
await page.check("#faultPath"); await page.check("#faultJoin"); await page.click("[data-run]"); await page.waitForSelector("#live .result.bad", { timeout: 25000 }); assert.equal(await page.locator("#live .result.bad").count(), 2); await has("#live .checks", /shortest history[\s\S]*Both rows are new/); await shot("check-fault"); ok("both planted faults are found");
await page.reload({ waitUntil: "domcontentloaded" }); await page.click('nav a[href="#play"]'); assert.equal((await text(G + ".gamelist")).match(/solved/g).length, 8); ok("solved games stay after a reload");
for (const v of ["start", "read", "plan"]) { await page.click(`a[href="#${v}"]`); await shot(v); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, v); } ok("all views fit the screen"); await page.click('a[href="#read"]'); await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(80); await page.click('#read a[href="#play-wave"]'); await page.goBack(); await page.waitForTimeout(120); assert.ok(await page.evaluate(() => scrollY) > 900, "back returns to the same place"); ok("back returns to the same place");
assert.deepEqual(problems, []); console.log("no page errors"); await browser.close();
