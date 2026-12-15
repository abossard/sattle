import { useCallback, useEffect, useRef, useState } from "react";
import { chain } from "../../../../engine/examples/rattle/pond";
import { advance, morning, setInlet, stepsPerSecond, type Encounter, type Pond } from "./ecosystem";
import { pondName } from "./glossary";
import { checkFood, openStudy, type Study, type Survey } from "./projection";

export function useVisit() {
  const [study, setStudy] = useState<Study>();
  const [data, setData] = useState<Survey>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [challenge, setChallenge] = useState(false);
  const [result, setResult] = useState("");
  const [attempts, setAttempts] = useState<string[]>([]);
  const [connection, setConnection] = useState(0);
  const [comparison, setComparison] = useState(false);
  const [prediction, setPrediction] = useState("");
  const [subject, select] = useState<typeof chain[number]>("Heron");
  const [walk, setWalk] = useState<string[]>([]);
  const [review, examine] = useState<Encounter>();
  const [clock, setClock] = useState(0);
  const world = useRef(morning());
  const original = useRef<Pond | null>(null);
  const alternative = useRef<Pond | null>(null);
  const generation = useRef(0);
  const reading = useRef(false);
  const update = useRef(false);
  const active = comparison && alternative.current ? alternative.current : world.current;
  const hold = paused || busy || inspecting || !!review;
  const reconnect = () => setConnection(i => i + 1);

  useEffect(() => {
    const id = ++generation.current;
    let opened: Study | undefined;
    setError("");
    setData(undefined);
    setStudy(undefined);
    setChallenge(false);
    openStudy().then(async engine => {
      if (id !== generation.current) return engine.discard();
      opened = engine;
      const now = await engine.sample(world.current, false);
      if (id === generation.current) { world.current.nutrients = now.readings.Nutrients / 1000; setData(now); setStudy(engine); }
    }).catch(e => { if (id === generation.current) setError((e as Error).message); });
    const discard = () => {
      if (opened) void opened.discard().catch(() => {});
      opened = undefined;
    };
    const exit = (e: PageTransitionEvent) => { if (!e.persisted) discard(); };
    window.addEventListener("pagehide", exit);
    return () => { generation.current++; discard(); window.removeEventListener("pagehide", exit); };
  }, [connection]);

  const refresh = useCallback(async (pond: Pond, transfer: boolean, rule?: number | string) => {
    if (!study || update.current) return "Wait for the pond to connect.";
    update.current = true;
    setBusy(true);
    setResult("");
    const id = ++generation.current;
    try {
      const next = await study.sample(pond, transfer, rule);
      if (generation.current !== id) return "The visit changed.";
      pond.nutrients = next.readings.Nutrients / 1000;
      setChallenge(transfer);
      setData(next);
      setError("");
      return next;
    } catch (e) {
      const message = (e as Error).message;
      if (generation.current === id && typeof rule !== "string") setError(message);
      return message;
    } finally {
      setBusy(false);
      update.current = false;
    }
  }, [study]);

  const tick = useCallback((steps: number) => {
    if (hold || !steps || update.current) return;
    advance(world.current, steps);
    if (alternative.current) advance(alternative.current, steps);
    const p = comparison && alternative.current ? alternative.current : world.current;
    const bucket = Math.floor(p.tick / 6);
    if (bucket !== Math.floor((p.tick - steps) / 6)) setClock(p.tick);
    if (!study || reading.current || error || (data && p.tick - data.tick < stepsPerSecond * 2)) return;
    const id = generation.current;
    reading.current = true;
    study.sample(p, challenge).then(answer => {
      if (id === generation.current) setData(answer);
    }).catch(e => {
      if (id === generation.current) setError((e as Error).message);
    }).finally(() => { reading.current = false; });
  }, [study, comparison, hold, challenge, data, error]);

  const change = async (action: "open" | "replay" | "reset" | "compare" | "skip") => {
    const next = action === "reset" ? morning() : structuredClone(action === "replay" ? original.current! : world.current);
    let twin = action === "reset" ? null : structuredClone(alternative.current);
    const compare = (action === "compare" && !comparison) || (action === "skip" && comparison);
    if (action === "open" || action === "replay") {
      twin = structuredClone(next);
      setInlet(next, true);
    } else if (action === "skip") {
      advance(next, 15 * stepsPerSecond);
      if (twin) advance(twin, 15 * stepsPerSecond);
    }
    const survey = await refresh(compare && twin ? twin : next, action === "reset" ? false : challenge, action === "reset" ? study?.original : undefined);
    if (typeof survey === "string") return;
    if (action === "open") original.current = structuredClone(world.current);
    if (action === "reset") { original.current = null; select("Heron"); setPrediction(""); }
    world.current = next;
    alternative.current = twin;
    setComparison(compare);
    setClock(next.tick);
  };

  const follow = (subject: string) => {
    if (!data || challenge) return;
    const path = [subject];
    while (path.length < chain.length) {
      const edge = data.meals.find(m => m.hunter === path.at(-1));
      if (!edge || !data.links.some(l => l.hunter === subject && l.food === edge.food)) break;
      path.push(edge.food);
    }
    setWalk(path);
  };

  const check = async (guess: string) => {
    if (!data) return;
    const id = generation.current;
    const test = await checkFood(data);
    if (id !== generation.current) return;
    const name = challenge ? "Backwater" : "Pond";
    const missing = test.issue?.match(/Missing DependsOn Species\/(.+) to Species\/(.+)/);
    const message = missing ? "The rule missed the link from " + pondName(missing[1]).toLowerCase() + " to " + pondName(missing[2]).toLowerCase() + ". Check how many links the rule can use."
      : test.issue || "All " + test.dependencies + " food links match the observations.";
    const conclusion = challenge && guess ? (guess === "4" ? "You predicted four links. " : "You predicted " + guess + (guess === "1" ? " link." : " links.") + " Each path to the algae has four links. ") + message : message;
    setResult(conclusion);
    setAttempts(a => [name + ". " + (study?.depth ? "The limit was " + study.depth + (study.depth === 1 ? " link. " : " links. ") : "") + conclusion, ...a]);
  };

  return {
    world, alternative, active, clock, review, examine, subject, select, walk, setWalk, follow, tick, change, study, busy, paused, setPaused, inspecting, setInspecting,
    data, error, reconnect, challenge, result, check, attempts, prediction, setPrediction, comparison,
    rule: async (rule: number | string) => {
      const survey = await refresh(active, challenge, rule);
      return typeof survey === "string" ? survey : null;
    },
    traceMeal: async (limit: number) => {
      const survey = study?.depth === limit ? data : await refresh(active, false, limit);
      return typeof survey === "string" ? undefined : survey;
    },
    transfer: () => refresh(active, !challenge),
  };
}
export type Visit = ReturnType<typeof useVisit>;
