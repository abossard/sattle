// Reads the paper as a visitor does: node site/tests/paper.mjs <address of paper/index.html> [width] [height] [light|dark] [folder for pictures]
// Playwright and Chrome are necessary. NODE_PATH gives the folder that contains Playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [address, w = 1280, h = 860, theme = "light", out] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }), problems = [];
const page = await browser.newPage({ viewport: { width: +w, height: +h }, colorScheme: theme });
page.setDefaultTimeout(8000);
page.on("pageerror", e => problems.push(e.message)); page.on("response", r => r.status() >= 400 && !/favicon/.test(r.url()) && problems.push(r.status() + " " + r.url()));
await page.goto(address, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForSelector(".storyboard svg", { timeout: 30000 });
const num = (id, want) => page.locator("#num-" + id).innerText().then(t => assert.match(t, want, id)), ok = t => console.log("ok", t);
const slide = async (fig, name, v) => { const s = page.locator(`#fig-${fig} [name=${name}]`); await s.focus(); await page.keyboard.press("Home"); for (let i = 0; i < v; i++) await page.keyboard.press("ArrowRight"); };

assert.equal(await page.locator(".math .katex-display").count(), 6); assert.equal(await page.locator(".katex-error").count(), 0); ok("six formulas");
for (const [i, want] of [[2, /No power/], [4, /Unknown/], [0, /^(?![\s\S]*Unknown)[\s\S]*No power/]]) { await page.evaluate(i => document.querySelectorAll(".story li")[i].scrollIntoView({ block: "center" }), i); await page.waitForFunction(([source, i]) => new RegExp(source).test(document.querySelector(".storyboard .scene").innerText), [want.source, i]); } ok("the drawn story follows the page");
await num("identity", /two fuses/); await page.click("#fig-identity [data-set]"); await num("identity", /one fuse/); await page.waitForFunction(() => /Has power/.test(document.querySelector("#fig-identity svg").textContent)); ok("identity");
await num("support", /w = 1 \+ 1 = 2.*phone: has power/s); await page.click("#fig-support [data-rec=r9]"); await num("support", /0 \+ 1 = 1.*has power/s); await page.click("#fig-support [data-rec=r10]"); await num("support", /not in the graph.*has power/s); await page.click("#fig-support [data-rec=r5]"); await num("support", /no power/); ok("support");
await num("change", /v\(Dad’s phone\) = max\(No, v\(Power strip\), v\(Charging pad\)\) = max\(No, Yes, Yes\) = Yes/); await page.click("#fig-change [data-rec=r8]"); await num("change", /max\(No, No, Yes\) = Yes.*T contains 5 of 12/s); await page.click("#fig-change [data-tag=tv]"); await num("change", /v\(TV\) = max\(No, v\(Power strip\)\) = max\(No, No\) = No/); ok("change");
await num("exactness", /2 · 4 \+ 6 · 2 \+ 2 · 2 = 24.*forgets 4/s); await slide("exactness", "db", 0); await num("exactness", /= 8 new pairs. Bob finds 8\./); ok("exactness");
await num("time", /a\(16:00, 16:00\) uses 1 of 3 notes.*Has power/s); await slide("time", "learned", 14); await num("time", /Grandma.*No power/s); ok("time");
await num("limits", /No rule is correct/); await page.click('#fig-limits [data-set="2"]'); await num("limits", /A correct rule exists/); ok("limits");
const lit = () => page.locator('[data-sym="exactness-4"].lit').count();
assert.equal(await lit(), 0); await page.locator('.symbols [data-sym="exactness-4"]').focus(); await page.keyboard.press("Enter"); await slide("exactness", "db", 2); await page.locator('.symbols [data-sym="exactness-4"]').click(); await page.locator('.symbols [data-sym="exactness-4"]').click(); assert.ok(await lit() >= 3, "formula, list and figure light up together"); ok("a symbol lights up in the formula, the list and the figure");
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll");
if (out) for (const id of ["identity", "support", "change", "exactness", "time", "limits", "measured", "related"]) await page.locator("#" + id).screenshot({ path: `${out}/${id}.png` });
assert.deepEqual(problems, []); console.log("no page errors"); await browser.close();
