import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowRight, AudioLines, BookA, BookOpen, GraduationCap, ChevronLeft, ChevronRight, EyeOff, Fish, Focus, Leaf, Microscope, Pause, Play, RotateCcw, Sunrise, Telescope, VolumeX, Waves, X } from "lucide-react";
import { disturb, stepsPerSecond } from "./ecosystem";
import Fieldbook, { clockTime, type Page } from "./Fieldbook";
import Lesson, { type Stop } from "./Lesson";
import { glossary, pondName } from "./glossary";
import { waterSounds } from "./sound";
import { createScene, type View } from "./scene";
import { useVisit } from "./visit";
import "./stillwater.css";

const ProjectionEditor = lazy(() => import("./ProjectionEditor"));

const spots = {
  Surface: { icon: Sunrise, title: "What does the heron eat?", description: "The heron catches small fish. Find out what the fish eat." },
  Underwater: { icon: Waves, title: "Beneath the surface", description: "Small fish swim between the reeds and the open water." },
  Skylight: { icon: Focus, title: "The sky from below", description: "Look at the water from below. You can see the sky through a circle of light." },
  Heron: { icon: Telescope, title: "The heron waits", description: "Watch where the heron looks. It strikes when a fish comes close." },
  Minnow: { icon: Fish, title: "Small fish", description: "Watch a fish leave the group to find food." },
  Daphnia: { icon: Microscope, title: "A single water flea", description: "The water flea uses its legs to collect food from the water." },
  Algae: { icon: Leaf, title: "Algae", description: "Algae use nutrients and sunlight. Water fleas feed on them." },
};

export default function Pond() {
  const visit = useVisit();
  const [view, setView] = useState<View>("Surface");
  const [stop, move] = useState<Stop | null>("Surface");
  const [page, open] = useState<Page | null>(null);
  const terms = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  const matches = Object.entries(glossary).filter(([term, text]) => (term + " " + text).toLowerCase().includes(search.toLowerCase().trim()));
  const [quiet, setQuiet] = useState(false);
  const [sound, setSound] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  const audio = useRef<ReturnType<typeof waterSounds> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [below, submerge] = useState(false);
  const [moment, seek] = useState(0);
  const [playing, play] = useState(false);
  const event = visit.review;
  const last = (event?.frames.length ?? 1) - 1;
  useEffect(() => { seek(0); play(false); submerge(false); }, [event]);
  useEffect(() => {
    if (!playing || !event) return;
    if (moment === last) { play(false); return; }
    const timer = setTimeout(() => seek(moment + 1), 100);
    return () => clearTimeout(timer);
  }, [event, moment, playing, last]);
  const [leg, step] = useState(0);
  const walking = visit.walk.length > 0;
  const target = event ? "Heron" : stop ?? (visit.walk[leg] as View | undefined) ?? view;
  const spot = spots[target];
  const stopWalk = () => {
    setView(target);
    step(0);
    visit.setWalk([]);
  };
  useEffect(() => {
    if (!walking || visit.paused || leg === visit.walk.length - 1) return;
    const timer = setTimeout(() => step(leg + 1), 15000);
    return () => clearTimeout(timer);
  }, [walking, visit.paused, leg, visit.walk]);
  const frame = useEffectEvent((scene: ReturnType<typeof createScene>, steps: number, now: number) => {
    visit.tick(steps);
    const pond = visit.active;
    const y = scene.render(event?.frames[moment] ?? pond, target, now, !!page && !walking && !event, !!event, below ? event?.frames[10].heron : undefined, !!stop);
    audio.current?.update(y, !visit.paused && !visit.inspecting && !event, pond);
  });
  const ripple = useEffectEvent((x: number, z: number) => {
    if (visit.paused || visit.inspecting || visit.busy || event) return;
    disturb(visit.world.current, x, z, .91);
    if (visit.alternative.current) disturb(visit.alternative.current, x, z, .91);
  });
  useEffect(() => {
    const surface = canvas.current!;
    let scene: ReturnType<typeof createScene>;
    try { scene = createScene(surface); }
    catch (e) { setFailure((e as Error).message); return; }
    let id = 0, last = 0, fraction = 0;
    const draw = (now: number) => {
      fraction += last ? (now - last) * stepsPerSecond / 1000 : 0;
      const steps = Math.floor(fraction);
      fraction -= steps;
      try {
        frame(scene, steps, now);
        if (!last) setReady(true);
        last = now;
        id = requestAnimationFrame(draw);
      } catch (e) { setFailure((e as Error).message); }
    };
    const visibility = () => { last = 0; if (document.hidden) { void audio.current?.close(); audio.current = null; setSound(false); } };
    const touch = (e: MouseEvent) => {
      const hit = scene.touch(e.clientX, e.clientY);
      if (hit) ripple(hit.x, hit.z);
    };
    surface.addEventListener("click", touch);
    document.addEventListener("visibilitychange", visibility);
    id = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(id);
      surface.removeEventListener("click", touch);
      document.removeEventListener("visibilitychange", visibility);
      scene.dispose();
      void audio.current?.close();
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (terms.current?.open || visit.inspecting || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "Escape") { if (event) visit.examine(undefined); else if (walking) stopWalk(); else if (stop && !visit.busy) move(null); else { setQuiet(false); open(null); } }
      if (e.key === " " && e.target === document.body) { e.preventDefault(); if (event) play(!playing); else visit.setPaused(!visit.paused); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [visit.inspecting, visit.paused, target, stop, visit.busy, walking, event, playing]);
  const ambient = () => {
    if (audio.current) { void audio.current.close(); audio.current = null; }
    else audio.current = waterSounds();
    setSound(!!audio.current);
  };
  const finish = (next: Page | null) => {
    setView(stop === "Heron" ? "Surface" : stop ?? view);
    move(null);
    open(next);
  };
  const focus = (next: View, keepGuide = false) => {
    setView(next);
    if (!keepGuide && matchMedia("(max-width: 760px)").matches) open(null);
  };
  const show = (p: Page) => open(page === p ? null : p);
  const enter = () => { open(null); setQuiet(true); };
  return <main className={"stillwater" + (stop ? " learning" : page ? " studying" : "")} aria-label="Stillwater">
    <canvas ref={canvas} className="pond-view" aria-label={"Living pond • " + spot.title} onClick={() => { if (quiet) setQuiet(false); }} />
    {!ready && <div className="pond-wait" role="status">Stillwater</div>}
    {walking && <div className="walk">
      <nav aria-label="Follow the food path">{visit.walk.map((name,i) => <button key={name} aria-current={leg === i ? "step" : undefined} onClick={() => step(i)}>{pondName(name)}</button>)}</nav>
      <button className="pond-icon" aria-label="End the walk" onClick={stopWalk}><X /></button>
      <section>
        <div key={target}><h2>{spot.title}</h2>
          <p>{leg < visit.walk.length - 1 ? spot.description : target === "Algae" ? "Algae feed water fleas. Small fish eat the water fleas. The heron eats the fish." : "Your rule stops here. Increase the limit to see what this animal eats."}</p>
        </div>
        <div className="actions">
          <button aria-label="Previous stop" disabled={leg === 0} onClick={() => step(leg - 1)}><ChevronLeft /></button>
          <button aria-label={visit.paused ? "Resume" : "Pause"} onClick={() => visit.setPaused(!visit.paused)}>{visit.paused ? <Play /> : <Pause />}</button>
          {leg < visit.walk.length - 1 ? <button aria-label="Next stop" onClick={() => step(leg + 1)}><ChevronRight /></button> :
            <button className="return" onClick={stopWalk}>Back to the rule</button>}
        </div>
      </section>
    </div>}
    {event && <div className="walk replay">
      <nav>Strike at {clockTime(event.tick)} · Fish {event.fish + 1}</nav>
      <button className="angle" onClick={() => submerge(!below)}>{below ? <Sunrise /> : <Waves />}{below ? "See from above" : "See underwater"}</button>
      <button className="pond-icon" aria-label="End review" onClick={() => visit.examine(undefined)}><X /></button>
      <section>
        <div><h2>{moment < 10 ? "Within reach?" : event.distance < event.reach ? "The catch" : "The escape"}</h2>
          <p>{moment < 10 ? "Watch the distance from the bill to the fish." :
            "The gap was " + (event.distance * 1000).toFixed(1) + " mm. It " + (event.distance < event.reach ? "was inside" : "reached or exceeded") + " the " + (event.reach * 1000).toFixed(1) + " mm limit for this fish."}</p>
        </div>
        <div className="actions">
          <button aria-label={playing ? "Pause strike" : "Play strike"} onClick={() => {
            if (moment === last) seek(0);
            play(!playing);
          }}>{playing ? <Pause /> : <Play />}</button>
          <input type="range" aria-label="Strike frame" min={0} max={last} value={moment} onChange={e => { play(false); seek(Number(e.target.value)); }} />
          <output>{moment + 1} / {last + 1}</output>
        </div>
      </section>
    </div>}
    {ready && !quiet && !walking && !event && <>
      <div className="shade" />
      <header className="pond-header">
        <button className="brand" aria-label="Stillwater home" onClick={() => { open(null); setView("Surface"); if (stop) move("Surface"); }}>
          <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 32c8 0 8-3 14-3s8 3 14 3 8-3 15-3M9 38c7-3 10-3 15-1s8 2 14 0M13 29c-2-7 3-9 7-15 1-2 1-6-4-5l-11 3 10 1c0 6-10 8-6 17M20 14c0 5 5 4 10 7l10 9M17 25c6-6 11 3 17 3M21 32l1 4m5-4 2 6"/>
            <path d="m20 10 5 1M15.5 11h.1" />
          </svg>Stillwater
        </button>
        {!stop && <div className="water-modes">{(["Surface","Underwater","Skylight"] as const).map(name => {
          const Icon = spots[name].icon;
          return <button key={name} onClick={() => focus(name)} aria-pressed={view === name}><Icon/>{name}</button>;
        })}</div>}
        <div className="utility">
          <button className="pond-icon" aria-label={sound ? "Mute pond" : "Listen to pond"} aria-pressed={sound} title="Pond sounds" onClick={ambient}>{sound ? <AudioLines /> : <VolumeX />}</button>
          <button className="terms-link" aria-label="Glossary" title="Glossary" onClick={() => { setSearch(""); terms.current?.showModal(); }}><BookA /><span>Glossary</span></button>
          {stop ? <>
            <button className="pond-icon" onClick={() => visit.setPaused(!visit.paused)} aria-label={visit.paused ? "Resume" : "Pause"}>{visit.paused ? <Play /> : <Pause />}</button>
            <button className="journal-link" disabled={visit.busy} onClick={() => finish(null)}>Explore freely</button>
          </> : <>
          <button className="pond-icon" title="Hide controls. Click or press Escape to return." aria-label="Hide controls" onClick={enter}><EyeOff /></button>
          <button className="journal-link" onClick={() => show("Journal")} aria-label="Field notes"><BookOpen /><span>Field notes</span></button>
          </>}
        </div>
      </header>
      {stop ? <Lesson game={visit} stop={stop} move={move} finish={finish} /> : <>
      {page ? <Fieldbook game={visit} page={page} open={open} focus={focus} close={() => open(null)} /> :
        <section className="invitation" key={view}>
          <div className="eyebrow"><i />{visit.comparison ? "Unchanged pond" : visit.world.current.inlet ? "With added nutrients" : "Rattle in Sattle"}</div>
          <h1>{spot.title}</h1><p>{spot.description}</p>
          <div className="actions">
            <button className="action" onClick={() => open("Food web")}>Trace the food web <ArrowRight /></button>
            <button className="secondary" onClick={() => open("Experiment")}>Experiment</button>
          </div>
        </section>}
      <footer className="pond-footer">
        <div className="playback">
          <button className="pond-icon" onClick={() => visit.setPaused(!visit.paused)} aria-label={visit.paused ? "Resume" : "Pause"}>{visit.paused ? <Play /> : <Pause />}</button>
          <span><time>{clockTime(visit.clock)}</time><small>{visit.paused ? "Paused" : "Pond time"}</small></span>
          <a className="lesson-link" href="./pond.html" target="_blank" rel="noopener" aria-label="Open tutorial in a new tab"><GraduationCap /><span>Tutorial</span></a>
        </div>
        <nav className="lenses" aria-label="Watch closely">{(["Heron","Minnow","Daphnia","Algae"] as const).map(n => {
          const Icon = spots[n].icon;
          return <button key={n} aria-pressed={view === n} onClick={() => focus(n)}><Icon/>{pondName(n)}</button>;
        })}</nav>
      </footer>
      </>}
      {visit.error && <div className="disconnection" role="alert">The live graph is unavailable. {visit.error}
        <button onClick={visit.reconnect}><RotateCcw />Reconnect</button></div>}
    </>}
    <dialog className="pond-terms" ref={terms} aria-labelledby="terms-heading">
      <div className="row">
        <h2 id="terms-heading">Glossary</h2>
        <button aria-label="Close glossary" onClick={() => terms.current?.close()}><X /></button>
      </div>
      <input type="search" aria-label="Find a term" placeholder="Find a term" value={search} onChange={e => setSearch(e.target.value)} />
      <dl key={search}>
        {matches.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}
      </dl>
      {!matches.length && <p role="status">No term matches your search.</p>}
    </dialog>
    {quiet && <button className="quiet-exit" aria-label="Show controls" onClick={() => setQuiet(false)}>Show controls</button>}
    {failure && <div className="disconnection" role="alert">The scene could not start. {failure}</div>}
    {visit.inspecting && visit.study && <Suspense fallback={<div className="pond-wait">Loading the editor…</div>}>
      <ProjectionEditor study={visit.study} save={visit.rule} close={() => visit.setInspecting(false)} />
    </Suspense>}
  </main>;
}
