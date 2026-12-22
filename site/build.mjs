// Builds the public site: node site/build.mjs [folder]. The text of the paper has one source, paper/README.md.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, ".."), site = import.meta.dirname, repo = "https://github.com/abossard/sattle/blob/main/";
const safe = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const target = href => href.startsWith("#") || href.includes("://") ? href : repo + new URL(href, "file:///paper/").pathname.slice(1);
const line = t => safe(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => `<a href="${target(href)}">${text}</a>`).replace(/"([^"<>]*)"(?![^<]*>)/g, "“$1”");
const names = { "Two records": "identity", "A result": "support", "The engine": "change", "The incremental": "exactness", "Each record": "time", "Some questions": "limits", "What we": "measured", "What is": "related", "Continue": "continue" };

export function paper(markdown) {
  const [head, ...sections] = markdown.trim().split(/\n## /), [title, ...abstract] = head.replace(/^# /, "").split("\n\n");
  const blocks = text => text.split(/\n\n+/).map(b => {
    if (b.startsWith("<details>") || b.startsWith("</details>")) return b;
    if (b.startsWith("- ")) return "<ul>" + b.split("\n").map(x => `<li>${line(x.slice(2))}</li>`).join("") + "</ul>";
    if (/^`[^`]+`$/.test(b)) return `<p class="formula">${safe(b.slice(1, -1)).replace(/(ΔA ⋈ ΔB)$/, "<b>$1</b>")}</p>`;
    if (/^\[(Play|Check|Explore):/.test(b)) return `<p class="go">${line(b).replaceAll(" · ", " ")}</p>`;
    return `<p>${line(b)}</p>`;
  }).join("\n");
  return `<header><h1>${line(title)}</h1></header>\n<p class="abstract">${line(abstract.join(" "))}</p>\n` + sections.map(s => {
    const [heading, ...rest] = s.split("\n"), body = rest.join("\n").trim(), id = names[Object.keys(names).find(n => heading.startsWith(n))];
    const figure = /<!-- figure: (\w+) \| ([\s\S]*?) -->\s*/.exec(body), text = `<h2 id="read-${id}">${line(heading)}</h2>\n${blocks(body.replace(figure?.[0] ?? "", ""))}`;
    return figure ? `<section class="spread"><div>\n${text}\n</div><figure><div id="fig-${figure[1]}" class="scroll"></div><figcaption>${line(figure[2])}</figcaption></figure></section>` : `<section class="known">\n${text}\n</section>`;
  }).join("\n");
}

if (process.argv[1] === import.meta.filename) {
  const out = resolve(process.argv[2] ?? resolve(root, "out/site"));
  mkdirSync(out, { recursive: true });
  cpSync(site, out, { recursive: true, filter: f => !/\/(tests|build\.mjs|package\.json)(\/|$)/.test(f) });
  const page = readFileSync(resolve(site, "index.html"), "utf8");
  writeFileSync(resolve(out, "index.html"), page.replace("<!-- paper -->", () => paper(readFileSync(resolve(root, "paper/README.md"), "utf8"))));
  console.log("site:", out);
}
