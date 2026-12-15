import { ArrowRight, Check, ChevronLeft, ChevronRight, CircleHelp, Fish, GitFork, Microscope, Network, Pause, Play, RotateCcw, Sprout, Telescope, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chain } from "../../../../engine/examples/rattle/pond";
import { stepsPerSecond, observe } from "./ecosystem";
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
  Heron: "A heron stands still to hunt. Watch where it looks when the school comes near.",
  Minnow: "The minnows follow their neighbours. They leave the shelter of the reeds to feed.",
  Daphnia: "This water flea moves with its antennae. It filters tiny algae from the water.",
  Algae: "Look for the green film on the stones. The long leaves nearby belong to larger plants.",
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
    <h2>{game.challenge ? "Another stretch of water" : "Follow a meal"}</h2>
    <p>{game.challenge ? "At the backwater, perch hunt minnows. Two paths now lead to algae. Does your rule still find every link?" : "The heron eats fish. Could it also depend on something it never touches?"}</p>
    {game.challenge ? <div className="recorded-web">
      <div className="section-label">Recorded at the backwater</div>
      {g?.meals.map(m => <span key={m.hunter + m.food}>{m.hunter} <ArrowRight size={12} /> {m.food}</span>)}
    </div> : <>
      <div className="chain" aria-label="Explore the food chain">
        {chain.map((tag, i) => {
          const key = tag;
          const Icon = icons[key];
          return <button key={tag} aria-pressed={subject === tag} onClick={() => { select(key); focus(key); }}>
            {i !== 0 && <ArrowRight size={13} />}<span><Icon size={20} /></span>{tag}</button>;
        })}
      </div>
      <p className="detail">{subjects[subject]}</p>
    </>}
    <div className="measure">
      <div className="row"><strong>Food links to follow</strong>
        <div className="stepper">
          <button aria-label="Follow one fewer link" disabled={!available || depth === undefined || depth <= (game.study?.minimum ?? 1)} onClick={() => void game.rule(Math.max(1, (depth ?? 2) - 1))}><ChevronLeft /></button>
          <output aria-label="Path length">{depth ?? "–"}</output>
          <button aria-label="Follow one more link" disabled={!available || depth === undefined || depth >= 8} onClick={() => void game.rule(Math.min(8, (depth ?? 0) + 1))}><ChevronRight /></button>
        </div>
      </div>
      <div className="rule-output" aria-live="polite">
        <span>{subject} eats</span><b>{direct.join(", ") || "No recorded prey"}</b>
        <span>Depends on</span><b>{targets.join(", ") || "No links found"}</b>
      </div>
      {!game.challenge && direct.some(d => targets.includes(d)) && <button className="text-action" disabled={!available} onClick={() => game.follow(subject)}><Play />Follow this path in the pond<ArrowRight /></button>}
      <button className="text-action" disabled={!available} onClick={() => game.setInspecting(true)}><Network />Edit and debug the rule<ArrowRight /></button>
    </div>
    {game.challenge && <label className="answer">How many steps does each path from the heron to algae take?
      <select value={guess} onChange={e => setGuess(e.target.value)}>
        <option value="">Make a prediction</option>{[1,2,3,4,5,6,7,8].map(n => <option key={n}>{n}</option>)}
      </select>
    </label>}
    <div className="row">
      <button className="action" disabled={!available || (game.challenge && !guess)} onClick={() => void game.check(guess)}>Check the rule <Check /></button>
      <button className="text-action" aria-expanded={hint} onClick={() => showHint(!hint)}><CircleHelp />Hint</button>
    </div>
    {hint && <p className="detail">Follow each arrow from the hunter to its food. The rule must work for paths up to eight links long. Count each food once.</p>}
    {!!game.result && <p ref={answer} role="status" className="outcome">{game.result}</p>}
    <button className="text-action next" disabled={!available} onClick={() => { select("Heron"); setGuess(""); void game.transfer(); }}><GitFork />{game.challenge ? "Return to the pond" : "Try the backwater"}</button>
    {known && <button className="text-action" disabled={!available} onClick={() => open("Experiment")}>Test the inlet <ArrowRight /></button>}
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
    <h2>{twin ? "Two mornings" : "Open the inlet"}</h2>
    {!twin ? <>
      <p>Fresh water carries nutrients into the pond. Which change do you expect to see first?</p>
      <div className="choices">{["More algae", "More water fleas", "A heron strike"].map(v =>
        <button aria-pressed={prediction === v} key={v} onClick={() => setPrediction(v)}><span />{v}</button>)}</div>
      <button className="action" disabled={!available || !prediction} onClick={() => { focus("Underwater", true); void change("open"); }}>Open the inlet <ArrowRight /></button>
      <p className="detail">Keep a second pond with the inlet closed. Both start with the same animals, weather and history. Growth runs faster here than in nature.</p>
    </> : <>
      <p>You predicted <strong>{prediction.toLowerCase()}</strong> first. Watch the two ponds at the same time after the change.</p>
      <div className="switch" role="group" aria-label="Compare mornings">
        {["Inlet open", "Inlet closed"].map((item,i) => <button key={item} disabled={!available} aria-pressed={comparison === !!i} onClick={() => { if (comparison !== !!i) void change("compare"); }}>{item}</button>)}
      </div>
      <table className="series"><thead><tr><th>{clockTime(elapsed)} elapsed</th><th>Open</th><th>Closed</th></tr></thead>
        <tbody>{[["Algae","Algae"],["Daphnia","Water fleas"],["Minnow","Minnows"],["Visits","Sightings"],["Strikes","Strikes"]].map(([tag,label]) =>
          <tr key={tag}><th>{label}</th><td className={!comparison ? "accent" : ""}>{trial[tag]}{tag === "Algae" || tag === "Daphnia" ? "%" : ""}</td><td className={comparison ? "accent" : ""}>{control[tag]}{tag === "Algae" || tag === "Daphnia" ? "%" : ""}</td></tr>)}</tbody></table>
      <p className="detail">Percentages show the share of the model’s full food supply. A sighting starts when a minnow enters the heron’s view after a gap.</p>
      <div className="row"><button className="action" disabled={!available} onClick={() => void change("skip")}>Advance 15 seconds <ArrowRight /></button>
        <button className="text-action" disabled={!available} onClick={() => void change("replay")}><RotateCcw />Replay</button></div>
      <p className="outcome">{elapsed < 8 * stepsPerSecond ? "Watch the algae. The water fleas need time to feed." : "Nutrients change the algae first. The minnows follow the water fleas. The heron can strike only when a fish comes within reach."}</p>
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
      <div className="row"><strong>Minnow count</strong><time>{clockTime(data.tick)}</time></div>
      <div className="rule-output"><span>From the bank</span><b>{bank}</b><span>From above</span><b>{overhead ?? "No reading"}</b></div>
      <p className="detail">{overhead === undefined ? "The overhead camera has no reading. A missing count does not mean an empty pond." :
        bank !== overhead ? "The counts disagree. A fish can hide behind a reed. Keep both observations and check again." :
        "The cameras agree. They observe the same fish. Adding their counts would count each fish twice."}</p>
    </div>}
    <div className="section-label">{game.comparison ? "Inlet closed" : "Observations"}</div>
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
