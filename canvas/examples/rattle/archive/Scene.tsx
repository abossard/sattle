import { Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { pond } from "./scenes/pond";
import type { Exhibit, Moment, Stage } from "./scenes/stage";

type Controls = {
  actions: Record<string, () => void>;
  update: (moment: Moment) => void;
  pause: (value: boolean) => void;
  reset: () => void;
  dispose: () => void;
};

const scenes = import.meta.glob<Record<string, (stage:Stage, first:Moment) => Exhibit>>("./scenes/{laboratory,harbor,coast,town}.ts");
export default function Scene({ moment, choose, record, title, paused, pause }: {
  moment: Moment; choose: Stage["choose"]; record: Stage["record"]; title: string; paused: boolean; pause: (paused:boolean) => void;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  const changes = useRef({ moment, choose, record, paused });
  changes.current = { moment, choose, record, paused };
  const [scene, load] = useState<(Controls & {audio?:(enabled:boolean)=>void}) | null>(null);
  const [actions, showActions] = useState<Controls["actions"]>({});
  const [expanded, expand] = useState(false);
  const [sound, listen] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    const canvas = surface.current!;
    let disposed = false, current: Controls | undefined;
    async function open() {
      const pick: Stage["choose"] = (id, graph) => changes.current.choose(id, graph);
      const select: Stage["record"] = (source, key) => changes.current.record(source, key);
      const { number } = moment;
      const area = number < 6 ? "laboratory" : [6, 7, 8, 15].includes(number) ? "harbor" :
        [10, 14, 16].includes(number) ? "town" : "coast";
      if (number === 9) current = await pond(canvas, changes.current.moment, pick);
      else {
        const [{ createStage }, exhibits] = await Promise.all([import("./scenes/stage"), scenes["./scenes/" + area + ".ts"]()]);
        if (disposed) return;
        current = createStage(canvas, exhibits[area], changes.current.moment, pick, select);
      }
      if (disposed) return current.dispose();
      current.pause(changes.current.paused);
      load(current);
    }
    void open().catch(e => { if (!disposed) fail(e.message); });
    return () => { disposed = true; current?.dispose(); };
  }, []);
  useEffect(() => {
    if (!scene) return;
    scene.update(moment);
    showActions(scene.actions);
  }, [scene, moment]);
  useEffect(() => { scene?.pause(paused); }, [scene, paused]);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") expand(false); };
    const background = document.querySelectorAll<HTMLElement>(".archive-toolbar, .location, .timeline, .exercise-pane, .activity, .archive-status");
    background.forEach(item => { item.inert = true; });
    window.addEventListener("keydown", close);
    return () => {
      background.forEach(item => { item.inert = false; });
      window.removeEventListener("keydown", close);
    };
  }, [expanded]);
  return <section className={"simulation" + (expanded ? " cinema" : "")} aria-label="Simulation">
    <div className="view">
      <canvas ref={surface} aria-label={title + ". Use the buttons below to explore the scene."} role="img" />
      {!scene && !error && <span className="loading">Opening the scene…</span>}
      {error && <p role="alert" className="error">The scene could not start. Check WebGL 2. {error}</p>}
      <div className="camera-tools">
        <button type="button" aria-label={paused ? "Resume motion" : "Pause motion"} title={paused ? "Resume motion" : "Pause motion"} onClick={() => pause(!paused)}>{paused ? <Play/> : <Pause/>}</button>
        <button type="button" aria-label="Reset camera" title="Reset camera" onClick={() => scene?.reset()}><RotateCcw/></button>
        {scene?.audio && <button type="button" aria-label="Sound" title="Sound" aria-pressed={sound} onClick={() => { listen(!sound); scene.audio?.(!sound); }}>{sound ? <Volume2/> : <VolumeX/>}</button>}
        <button type="button" aria-label={expanded ? "Close large view" : "Enlarge view"} title={expanded ? "Close large view" : "Enlarge view"} onClick={() => expand(!expanded)}>{expanded ? <Minimize2/> : <Maximize2/>}</button>
      </div>
    </div>
    <div className="scene-actions">
      {Object.entries(actions).map(([name, action]) => <button type="button" key={name} onClick={() => { if (paused) pause(false); action(); }}>{name}</button>)}
    </div>
  </section>;
}
