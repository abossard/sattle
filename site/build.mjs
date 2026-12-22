// Builds the public site: node site/build.mjs [folder]. The paper has one source, paper/README.md.
import katex from "katex";
import { picture } from "./draw.js";
import { recompute } from "./engine.js";
import { rows, things, tonight } from "./home.js";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, ".."), site = import.meta.dirname, home = "https://abossard.github.io/sattle/", repo = "https://github.com/abossard/sattle/blob/main/";
const safe = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const target = href => href.startsWith(home) ? "../" + href.slice(home.length) : href.includes("://") ? href : repo + new URL(href, "file:///paper/").pathname.slice(1);
const tex = (t, displayMode) => katex.renderToString(t, { displayMode, throwOnError: true, strict: false, trust: c => c.command === "\\htmlData" });

// marks: [tex, symbol]. The formula shows each marked part as one symbol that a person can select.
const mark = (t, marks) => {
  const held = [];
  for (const [part, sym] of [...marks].sort((a, b) => b[0].length - a[0].length)) t = t.split(part).join(`@${held.push(`\\htmlData{sym=${sym}}{${part}}`) - 1}@`);
  while (/@\d+@/.test(t)) t = t.replace(/@(\d+)@/g, (_, i) => held[i]);
  return t;
};
function line(t, marks = []) {
  const math = [];
  return safe(t.replace(/\$([^$]+)\$/g, (_, m) => `%%${math.push(tex(mark(m, marks), false)) - 1}%%`))
    .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => `<a href="${target(href)}">${text}</a>`)
    .replace(/"([^"<>]*)"(?![^<]*>)/g, "“$1”").replace(/%%(\d+)%%/g, (_, i) => math[i]);
}
export const names = { "The idea": "idea", "Two records": "identity", "A result": "support", "The engine": "change", "The incremental": "exactness", "Each record": "time", "Some questions": "limits", "What we": "measured", "What is": "related", "Continue": "continue" };

export function paper(markdown) {
  const [head, ...sections] = markdown.trim().split(/\n## /), [title, subtitle, abstract] = head.replace(/^# /, "").split("\n\n");
  const body = sections.map(s => {
    const [heading, ...rest] = s.split("\n"), id = names[Object.keys(names).find(n => heading.startsWith(n))], out = [];
    let marks = [], formula = -1;
    for (const b of rest.join("\n").trim().split(/\n\n+/)) {
      const figure = /^<!-- figure: (\w+) \| ([\s\S]*?) -->$/.exec(b), list = /^(- |1\. )/.test(b) && b.split("\n").map(x => x.replace(/^(- |\d+\. )/, ""));
      if (figure) out.push(`<figure><div id="fig-${figure[1]}" class="fig"></div><figcaption>${line(figure[2])}</figcaption></figure>`);
      else if (/^<\/?details>/.test(b)) out.push(b);
      else if (b.startsWith("$$")) formula = out.push(b.slice(2, -2).trim()) - 1;
      else if (list && formula === out.length - 1 && formula >= 0) {
        marks = list.map((x, i) => [/^\$([^$]+)\$/.exec(x)[1], `${id}-${i + 1}`]);
        out[formula] = `<div class="math"><div class="formula scroll">${tex(mark(out[formula], marks), true)}</div><p class="numbers" id="num-${id}" aria-live="polite"></p>
<ul class="symbols">${list.map((x, i) => `<li><button data-sym="${id}-${i + 1}">${tex(marks[i][0], false)}</button><span>${line(x.replace(/^\$[^$]+\$ /, ""))}</span></li>`).join("")}</ul></div>`;
      } else if (list) out.push(b.startsWith("1.") ? `<ol class="story">${list.map(x => `<li>${line(x)}</li>`).join("")}</ol>` : `<ul>${list.map(x => `<li>${line(x)}</li>`).join("")}</ul>`);
      else if (/^\[[^\]]+\]\([^)]+\)$/.test(b)) out.push(`<p class="go">${line(b)}</p>`);
      else out.push(`<p>${line(b, marks)}</p>`);
    }
    return `<section id="${id}"><h2><span>${line(heading)}</span></h2>\n${out.join("\n")}\n</section>`;
  });
  return { title, subtitle, abstract: `<p>${line(abstract)}</p>`, story: body[0], body: body.slice(1).join("\n") };
}

if (process.argv[1] === import.meta.filename) {
  const out = resolve(process.argv[2] ?? resolve(root, "out/site"));
  cpSync(site, out, { recursive: true, filter: f => !/\/site\/(tests|node_modules|build\.mjs|package(-lock)?\.json)(\/|$)/.test(f) });
  const fonts = resolve(site, "node_modules/katex/dist"), lib = resolve(out, "paper/katex"), parts = paper(readFileSync(resolve(root, "paper/README.md"), "utf8"));
  mkdirSync(resolve(lib, "fonts"), { recursive: true });
  cpSync(resolve(fonts, "katex.min.css"), resolve(lib, "katex.min.css"));
  for (const f of readdirSync(resolve(fonts, "fonts"))) if (f.endsWith(".woff2")) cpSync(resolve(fonts, "fonts", f), resolve(lib, "fonts", f));
  // The site has its own fonts, so no visitor waits for a different server.
  for (const [name, file] of Object.entries({ newsreader: "@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2", caveat: "@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2", "plex-mono-400": "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", "plex-mono-600": "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2" })) {
    cpSync(resolve(site, "node_modules", file), resolve(out, "fonts", `${name}.woff2`));
    cpSync(resolve(site, "node_modules", file, "../../LICENSE"), resolve(out, "fonts", `${name}.license.txt`));
  }
  // Both pages use the same shapes for arrows, plugs and hatching.
  const defs = /<svg class="defs"[\s\S]*?<\/svg>/.exec(readFileSync(resolve(site, "index.html"), "utf8"))[0];
  // The README shows this drawing of the home. It needs no image file in Git.
  const list = [...rows.filter(r => r.id !== "r8"), tonight[1].row], states = new Map(Object.entries(recompute(things, list, []).value));
  const drawing = picture({ rows: [...rows, tonight[1].row], gone: new Set(["r8"]), states, chosen: "tv", live: false });
  writeFileSync(resolve(out, "home.svg"), drawing.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="620" ').replace(">", () => `>${defs.replace(/<\/?svg[^>]*>/g, "")}<style><![CDATA[${readFileSync(resolve(site, "style.css"), "utf8")}]]></style>`));
  const page = readFileSync(resolve(site, "paper/index.html"), "utf8").replace("<!-- defs -->", () => defs);
  writeFileSync(resolve(out, "paper/index.html"), page.replace(/<!-- (subtitle|abstract|story|body) -->/g, (_, part) => parts[part]));
  console.log("site:", out);
}
