import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleHelp, Fish, GitFork, Microscope, Network, Pause, Play, RotateCcw, Sprout, Telescope, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chain } from "../../../../engine/examples/rattle/pond";
import { stepsPerSecond, observe } from "./ecosystem";
import { pondName } from "./glossary";
import type { Visit } from "./visit";
import type { View } from "./scene";

export type Page = "Food web" | "Experiment" | "Journal";
const pages = ["Food web", "Experiment", "Journal"] as const;
export const clockTime = (ticks: number) => {
  const seconds = Math.floor(ticks / stepsPerSecond);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
};

const icons = { Heron: Telescope, Minnow: Fish, Daphnia: Microscope, Algae: Sprout };
const subjects = {
  Heron: "The heron waits in shallow water. Watch where it looks when small fish come near.",
  Minnow: "The small fish swim together. They leave the reeds to look for water fleas.",
  Daphnia: "A water flea collects tiny algae from the water with its legs.",
  Algae: "Algae use light to make their own food. Look for the green algae on the stones.",
};

function Food({ game, focus, open }: { game: Visit; focus: (v: View) => void; open: (p: Page) => void }) {
  const { subject, select } = game;
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => { answer.current?.scrollIntoView({ block: "nearest" }); }, [game.attempts]);
  const [hint, showHint] = useState(false);
  const [guess, setGuess] = useState("");
  const g = game.data, depth = game.study?.depth;
  const targets = g?.links.filter(l => l.hunter === subject).map(l => l.food) ?? [];
  const direct = g?.meals.filter(l => l.hunter === subject).map(l => l.food) ?? [];
  const known = g?.links.some(l => l.hunter === "Heron" && l.food === "Algae");
  const available = !!g && !game.busy && !game.error;
  return <>
    <h2>{game.challenge ? "What changes in the backwater?" : "What does each animal eat?"}</h2>
    <p>{game.challenge ? "In the backwater, the heron eats perch. Two paths connect the heron to algae. Does your rule find every food source?" : "Select an animal to see what it eats. Each link connects an animal to its food."}</p>
    {game.challenge ? <div className="recorded-web">
      <div className="section-label">Recorded meals</div>
      {g?.meals.map(m => <span key={m.hunter + m.food}>{pondName(m.hunter)} <ArrowRight size={12} /> {pondName(m.food)}</span>)}
    </div> : <>
      <div className="chain" aria-label="Explore the food chain">
        {chain.map((tag, i) => {
          const key = tag;
          const Icon = icons[key];
          return <button key={tag} aria-pressed={subject === tag} onClick={() => { select(key); focus(key); }}>
            {i !== 0 && <ArrowRight size={13} />}<span><Icon size={20} /></span>{pondName(tag)}</button>;
        })}
      </div>
      <p className="detail">{subjects[subject]}</p>
    </>}
    <div className="measure">
      <div className="row"><strong>Maximum links per path</strong>
        <div className="stepper">
          <button aria-label="Decrease the limit" disabled={!available || depth === undefined || depth <= (game.study?.minimum ?? 1)} onClick={() => void game.rule(Math.max(1, (depth ?? 2) - 1))}><ChevronLeft /></button>
          <output aria-label="Path length">{depth ?? "–"}</output>
          <button aria-label="Increase the limit" disabled={!available || depth === undefined || depth >= 8} onClick={() => void game.rule(Math.min(8, (depth ?? 0) + 1))}><ChevronRight /></button>
        </div>
      </div>
      <p className="detail">A limit of one shows only what the animal eats. Increase the limit to find indirect needs.</p>
      <div className="rule-output" aria-live="polite">
        <span>Selection</span><b>{pondName(subject)}</b>
        <span>Recorded food</span><b>{direct.map(pondName).join(", ") || "None"}</b>
        <span>Food sources</span><b>{targets.map(pondName).join(", ") || "None"}</b>
      </div>
      {!game.challenge && direct.some(d => targets.includes(d)) && <button className="text-action" disabled={!available} onClick={() => game.follow(subject)}><Play />Follow this path in the pond<ArrowRight /></button>}
      <button className="text-action" disabled={!available} onClick={() => game.setInspecting(true)}><Network />Edit and debug the rule<ArrowRight /></button>
    </div>
    {game.challenge && <label className="answer">How many links does each path from the heron to algae have?
      <select value={guess} onChange={e => setGuess(e.target.value)}>
        <option value="">Make a prediction</option>{[1,2,3,4,5,6,7,8].map(n => <option key={n}>{n}</option>)}
      </select>
    </label>}
    <div className="row">
      <button className="action" disabled={!available || (game.challenge && !guess)} onClick={() => void game.check(guess)}>Check the rule <Check /></button>
      <button className="text-action" aria-expanded={hint} onClick={() => showHint(!hint)}><CircleHelp />Hint</button>
    </div>
    {hint && <p className="detail">Start with the heron. Count one link for each meal along a path. Your rule can follow up to eight links. If two paths lead to the same food, count that food only once for each animal.</p>}
    {!!game.result && <p ref={answer} role="status" className="outcome">{game.result}</p>}
    <button className="text-action next" disabled={!available} onClick={() => { select("Heron"); setGuess(""); void game.transfer(); }}><GitFork />{game.challenge ? "Return to the pond" : "Try the backwater"}</button>
    {known && <button className="text-action" disabled={!available} onClick={() => open("Experiment")}>Try the experiment <ArrowRight /></button>}
  </>;
}

function Experiment({ game, focus }: { game: Visit; focus: (v: View, keepGuide?: boolean) => void }) {
  const { prediction, setPrediction, alternative, data, comparison, change, active } = game;
  const twin = alternative.current;
  const available = !!data && !game.busy && !game.error;
  const control = twin ? Object.fromEntries(observe(twin).map(q => [q.tag,q.amount])) : {};
  const trial = Object.fromEntries(observe(game.world.current).map(q => [q.tag,q.amount]));
  const elapsed = game.clock - game.world.current.changedAt;
  return <>
    <h2>{twin ? "Compare the two ponds" : "What will change first?"}</h2>
    {!twin ? <>
      <p>Nutrients help algae grow. What do you expect to happen first when you add nutrients to one pond?</p>
      <div className="choices">{["More algae grow.", "There are more water fleas.", "The heron strikes."].map(v =>
        <button aria-pressed={prediction === v} key={v} onClick={() => setPrediction(v)}><span />{v}</button>)}</div>
      <button className="action" disabled={!available || !prediction} onClick={() => { focus("Underwater", true); void change("open"); }}>Add nutrients <ArrowRight /></button>
      <p className="detail">Both ponds start with the same animals and weather. The second pond gets no extra nutrients. Algae grow faster in this model than in nature.</p>
    </> : <>
      <p>You chose <strong>“{prediction}”</strong> Compare the measurements from both ponds at the same time.</p>
      <div className="switch" role="group" aria-label="Select a pond">
        {["With added nutrients", "Unchanged pond"].map((item,i) => <button key={item} disabled={!available} aria-pressed={comparison === !!i} onClick={() => { if (comparison !== !!i) void change("compare"); }}>{item}</button>)}
      </div>
      <table className="series"><thead><tr><th>{clockTime(elapsed)} elapsed</th><th>Added nutrients</th><th>Unchanged</th></tr></thead>
        <tbody>{[["Algae","Algae"],["Daphnia","Water fleas"],["Minnow","Small fish"],["Visits","Sightings"],["Strikes","Strikes"]].map(([tag,label]) =>
          <tr key={tag}><th>{label}</th><td className={!comparison ? "accent" : ""}>{trial[tag]}{tag === "Algae" || tag === "Daphnia" ? "%" : ""}</td><td className={comparison ? "accent" : ""}>{control[tag]}{tag === "Algae" || tag === "Daphnia" ? "%" : ""}</td></tr>)}</tbody></table>
      <p className="detail">For algae and water fleas, 100% is the largest amount that the model allows. A sighting starts when the heron sees a fish for the first time or after a gap.</p>
      <div className="row"><button className="action" disabled={!available} onClick={() => void change("skip")}>Advance 15 seconds <ArrowRight /></button>
        <button className="text-action" disabled={!available} onClick={() => void change("replay")}><RotateCcw />Replay</button></div>
      <p className="outcome">{elapsed < 8 * stepsPerSecond ? "Compare the amount of algae first. Water fleas need time to feed." : "The added nutrients help algae grow. Water fleas have more food. Small fish follow the water fleas. The heron can strike when a fish comes close."}</p>
      <button className="text-action" onClick={() => focus("Heron")}><Telescope />Watch the heron</button>
      <p className="detail">{active.events[0].text}</p>
      {active.encounters.some(e => e.frames.length === 34) && <button className="text-action" onClick={() => game.examine(active.encounters.find(e => e.frames.length === 34))}><Play />Watch the last strike</button>}
      <button className="text-action" disabled={!available} onClick={() => void change("reset")}><RotateCcw />Return to the first morning</button>
    </>}
  </>;
}

function Journal({ game }: { game: Visit }) {
  const { data, active } = game;
  const [note, write] = useState(() => { try { return localStorage.getItem("rattle.pond.note") ?? ""; } catch { return ""; } });
  const bank = data?.readings.Bank, overhead = data?.readings.Overhead;
  return <>
    <h2>Field notes</h2>
    {data && <div className="measure">
      <div className="row"><strong>Number of small fish</strong><time>{clockTime(data.tick)}</time></div>
      <div className="rule-output"><span>From the bank</span><b>{bank}</b><span>From above</span><b>{overhead ?? "No reading"}</b></div>
      <p className="detail">{overhead === undefined ? "The camera above the pond has no reading. Fish can still be in the pond." :
        bank !== overhead ? "The counts disagree. A fish can hide behind a reed. Keep both observations and check again." :
        "The cameras see the same fish. If you add the two counts, you count each fish twice."}</p>
    </div>}
    <div className="section-label">{game.comparison ? "Unchanged pond" : game.alternative.current ? "With added nutrients" : "Observations"}</div>
    <ol className="log">{active.events.map((e,i) => {
      const encounter = active.encounters.find(t => t.tick === e.tick && t.frames.length === 34);
      return <li key={e.tick + "/" + i}><time>{clockTime(e.tick)}</time><span>{e.text}
        {encounter && <button className="text-action" onClick={() => game.examine(encounter)}><Play />Review strike</button>}
      </span></li>;
    })}</ol>
    <label className="answer">What evidence changed your mind?
      <textarea value={note} rows={3} onChange={e => {
        write(e.target.value);
        try { localStorage.setItem("rattle.pond.note", e.target.value); } catch {}
      }} />
    </label>
    {game.attempts.length > 0 && <><div className="section-label">Rule checks this visit</div>{game.attempts.map((a,i) => <p key={i} className="detail">{a}</p>)}</>}
  </>;
}

export default function Fieldbook({ game, page, open, focus, close }: { game: Visit; page: Page; open: (p: Page) => void; focus: (v: View, keepGuide?: boolean) => void; close: () => void }) {
  return <aside className="fieldbook" aria-label="Field guide">
    <div className="tabs">{pages.map(p => <button key={p} aria-pressed={page === p} onClick={() => open(p)}>{p}</button>)}
      <button aria-label="Close guide" onClick={close}><X /></button>
    </div>
    <section key={page} className="pages">
      {page === "Food web" ? <Food game={game} focus={focus} open={open} /> : page === "Experiment" ? <Experiment game={game} focus={focus} /> : <Journal game={game} />}
    </section>
    <div className="footnote"><span className="pulse" />{game.error ? "Observation interrupted" : game.busy ? "Checking the rule…" : game.data ? "Sattle  ·  " + clockTime(game.data.tick) : "Connecting to Sattle…"}
      <button onClick={() => game.setPaused(!game.paused)}>{game.paused ? <Play /> : <Pause />}{game.paused ? "Resume" : "Pause"}</button>
    </div>
  </aside>;
}
