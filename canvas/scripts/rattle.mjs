import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exercise, openGame } from "../../engine/examples/rattle/archive/game.mjs";

const { values } = parseArgs({ options: { port: { type: "string", default: "5392" }, visit: { type: "string" } } });
const visits = ["tutorial", "before", "after", "later"];
if (values.visit && !visits.includes(values.visit)) throw new Error("Choose tutorial, before, after or later.");
const dist = resolve(import.meta.dirname, "../dist");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const players = new Map();
const server = createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.headers.host !== "127.0.0.1:" + server.address().port) return send(403, {});
    if (req.method === "GET" && (req.url === "/" || req.url === "/rattle.html" || /^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(req.url))) {
      const file = req.url === "/" ? "rattle.html" : req.url;
      const data = await readFile(join(dist, file));
      res.writeHead(200, { "content-type": mime[extname(file)], "cache-control": "no-cache" });
      return res.end(data);
    }
    if (req.method !== "POST" || req.url !== "/archive" || req.headers["content-type"] !== "application/json" ||
      req.headers.origin !== "http://" + req.headers.host) return send(404, {});
    let body = "";
    req.setEncoding("utf8");
    for await (const data of req) {
      body += data;
      if (body.length > 1048576) return send(413, { error: "The draft is too large." });
    }
    const request = JSON.parse(body);
    const cookieName = "rattle" + server.address().port;
    const cookie = req.headers.cookie?.split("; ").find(pair => pair.startsWith(cookieName+"="))?.slice(cookieName.length+1);
    let browser = players.get(cookie);
    if (!browser && request.action !== "open") return send(409, { error: "Open the case again." });
    if (!browser) {
      const id = randomUUID();
      res.setHeader("set-cookie", cookieName + "=" + id + "; HttpOnly; SameSite=Strict; Path=/");
      browser = { progress: new Map(visits.map(visit => [visit, new Map()])), pages: new Map() };
      players.set(id, browser);
    }
    const tab = request.tab;
    if (typeof tab !== "string" || tab.length !== 36) return send(400, { error: "Open the archive again." });
    let player = browser.pages.get(tab);
    if (!player) {
      if (request.action !== "open") return send(409, { error: "Open the case again." });
      player = { queue: Promise.resolve() };
      browser.pages.set(tab, player);
    }
    const release = async () => {
      await player.game?.close();
      player.game = undefined;
    };
    const processRequest = async () => {
      clearTimeout(player.idle);
      if (request.action === "close") {
        if (request.id === player.id) { await release(); browser.pages.delete(tab); }
        return {};
      }
      if (request.action === "open") {
        const visit = values.visit ?? request.visit, number = request.number;
        const count = visit === "tutorial" ? 17 : visit === "before" ? 1 : 3;
        if (!visits.includes(visit) || !Number.isInteger(number) || number < 0 || number >= count)
          throw new Error("Select an available case.");
        const example = visit === "tutorial" && number < 14 && request.example === true;
        const selection = { visit, number, example };
        const earlier = browser.progress.get(visit);
        await release();
        player.selection = selection;
        player.id = randomUUID();
        player.game = await openGame(selection, earlier);
        const titles = Array.from({ length: count }, (_, i) =>
          exercise({ visit, number: i, example: false }).title);
        return { id: player.id, selection, titles, locked: !!values.visit, solved: [...earlier.keys()], ...player.game.info };
      }
      if (!player.selection || request.id !== player.id) throw new Error("This visit ended. Open the case again.");
      player.game ??= await openGame(player.selection, browser.progress.get(player.selection.visit));
      return player.game.handle(request);
    };
    const pending = player.queue.then(processRequest).finally(() => {
      if (player.game && !player.game.publishing) {
        player.idle = setTimeout(() => {
          player.queue = player.queue.then(release);
        }, 15 * 60 * 1000).unref();
      }
    });
    player.queue = pending.catch(() => {});
    send(200, await pending);
  } catch (error) {
    send(400, { error: error.message, diagnostics: error.diagnostics });
  }
});

server.listen(Number(values.port), "127.0.0.1", () => console.log("Rattle in Sattle at http://127.0.0.1:" + server.address().port + "/"));
async function stop() {
  server.close();
  const pages = [...players.values()].flatMap(browser => [...browser.pages.values()]);
  await Promise.all(pages.map(async player => { await player.queue; clearTimeout(player.idle); await player.game?.close(); }));
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
