import { openWorkspace } from "./world.js";
import { mountExplore } from "./explore.js";
import { mountGames, games } from "./games.js";
import { mountCost, mountFigures } from "./paper.js";
import { mountCheck } from "./check.js";
import { mountPlan } from "./plan.js";
const spine = [
  ["Identity", "Two records can describe one item", "hares", "The merge is in the town archive, case 8", "The counts agree with the Sattle engine"],
  ["Support", "A result stays while one support stays", "cut", "Withdraw record 2, then record 3", "The page tries each smaller solution"],
  ["Change", "The engine calculates only what a change can reach", "wave", "Set the size to 1,000 copies", "2,000 random histories and a recalculation"],
  ["Exactness", "The incremental calculation must be exact", "clerk", "Read the result of the recalculation", "Put a fault into the engine"],
  ["Time", "Each record has two times", "board", "Withdraw a record, then move the history back", "All 496 pairs of times"],
  ["Limits", "Some questions have no answer in the records", "worlds", "Set a camera to off", "Six pairs of worlds"],
];
const title = id => games.find(g => g.id === id).title;
const $ = id => document.getElementById(id), store = "sattle";
const views = ["start", "read", "explore", "play", "check", "plan"];
const saved = () => { try { return JSON.parse(localStorage.getItem(store)) ?? {}; } catch { return {}; } };

function boot(data) {
  let play = data.play ?? saved().play ?? {}, draws = [];
  const ws = openWorkspace(data.world, () => draws.forEach(d => d()));
  draws = [mountExplore($("hero"), ws, true), mountExplore($("bench"), ws, false)];
  const open = mountGames($("games"), play, s => { play = s; try { localStorage.setItem(store, JSON.stringify({ play: s })); } catch { /* the page works without storage */ } });
  $("spine").innerHTML = `<div class="head"><span>Idea</span><span>Read</span><span>Play</span><span>Explore</span><span>Check</span></div>` + spine.map(([idea, text, game, move, check]) => `<div><b>${idea}</b><a href="#read-${idea.toLowerCase()}">${text}</a><a href="#play-${game}">${title(game)}</a><a href="#explore">${move}</a><span>${check}</span></div>`).join("");
  mountCost($("fig-change")); mountFigures($); mountCheck($("live")); mountPlan($("today"), $("route"));
  const seen = {}; let back = false;
  self.navigation?.addEventListener("navigate", e => { seen[location.hash] = scrollY; back = e.navigationType === "traverse"; });
  const show = () => {
    const [name, part] = location.hash.slice(1).split("-"), view = views.includes(name) ? name : "start";
    views.forEach(v => { $(v).hidden = v !== view; });
    document.querySelectorAll("nav a").forEach(a => a.getAttribute("href") === "#" + view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    if (view === "play" && games.some(g => g.id === part)) open.open(part);
    const at = view !== "play" && part && $(view + "-" + part);
    for (const box of $(view).querySelectorAll(".scene,.stage:has(.picture),#fig-support")) if (!box.scrollLeft) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    back && location.hash in seen ? scrollTo(0, seen[location.hash]) : at ? at.scrollIntoView() : scrollTo(0, 0);
  };
  addEventListener("hashchange", show); show();
  self.claude?.hot?.snapshot?.(() => ({ world: ws.state, play }));
}
const hot = self.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
