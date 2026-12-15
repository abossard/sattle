import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chain } from "../../../../engine/examples/rattle/pond";
import { checkFood } from "./projection";
import type { Visit } from "./visit";
import type { Page } from "./Fieldbook";

export type Stop = "Surface" | "Minnow" | "Daphnia" | "Algae" | "Heron";
const order: Stop[] = ["Surface", "Minnow", "Daphnia", "Algae", "Heron"];
const names = { Heron: "Heron", Minnow: "Minnow", Daphnia: "Water flea", Algae: "Algae" };

export default function Lesson({ game, stop, move, finish }: {
  game: Visit; stop: Stop; move: (stop: Stop) => void; finish: (page: Page) => void;
}) {
  const [feedback, explain] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const step = order.indexOf(stop);
  const reached = Math.min(3, step);
  const survey = game.data;
  const counts = chain.map(animal => survey?.links.filter(l => l.hunter === animal).length ?? 0);
  const ready = !!survey && !game.busy && !game.error;
  useEffect(() => {
    explain("");
    if (end.current?.parentElement) end.current.parentElement.scrollTop = 0;
    if (step) title.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => { if (feedback) end.current?.scrollIntoView({ block: "nearest" }); }, [feedback]);

  const trace = async (limit: number) => {
    if (!ready) return;
    explain("");
    const found = await game.traceMeal(limit);
    if (!found) return;
    if (limit <= reached) {
      explain(limit === 1 ? "One arrow stops at the minnow. Count the next arrow to reach its food."
        : "Two arrows reach the water flea. Include one more arrow to see what it eats.");
      return;
    }
    const target = chain[limit];
    if (!found.links.some(l => l.hunter === "Heron" && l.food === target)
      || !found.meals.some(m => m.hunter === chain[limit - 1] && m.food === target)) {
      explain("The rule did not find the next meal. Check the food web in the guide.");
      return;
    }
    if (limit === 3 && (await checkFood(found)).issue) {
      explain("Some food links are missing. Open the food web to check the rule.");
      return;
    }
    move(target);
  };
  const back = async () => {
    if (!ready) return;
    const previous = order[step - 1];
    if (step <= 3 && !await game.traceMeal(Math.max(1, step - 1))) return;
    move(previous);
  };
  return <>
    <div className="lesson-trail" aria-label="What the heron needs">
      {step > 0 && chain.slice(0, reached + 1).map((animal, i) => <div key={animal} aria-current={i === reached && step !== 4 ? "step" : undefined}>
        {i > 0 && <span>eats<ArrowRight /></span>}<strong>{names[animal]}</strong>
      </div>)}
    </div>
    <section className="lesson" aria-label="Guided lesson">
      <div className="eyebrow">{step > 0 ? <button aria-label="Previous lesson step" disabled={!ready} onClick={() => void back()}><ArrowLeft /></button> : <i />}
        {step === 4 ? "Lesson complete" : "First lesson · " + (step + 1) + " of 4"}
      </div>
      <div key={stop} className="prompt">
        {stop === "Surface" && <>
          <h1 ref={title} tabIndex={-1}>What feeds the heron?</h1>
          <p>This heron catches small fish called minnows. Follow their food to find out why the bird needs algae.</p>
          <button className="action" disabled={!ready} onClick={() => void trace(1)}>
            {ready ? "Follow the minnow" : "Connecting to the pond…"}<ArrowRight />
          </button>
        </>}
        {stop === "Minnow" && <>
          <h1 ref={title} tabIndex={-1}>What does the minnow eat?</h1>
          <p>Each arrow means “eats”. Your rule sets how many arrows to follow. How many do you need from the heron to the minnow’s food?</p>
          <div className="actions">
            <button className="secondary" disabled={!ready} onClick={() => void trace(1)}>Follow 1 arrow</button>
            <button className="secondary" disabled={!ready} onClick={() => void trace(2)}>Follow 2 arrows</button>
          </div>
        </>}
        {stop === "Daphnia" && <>
          <h1 ref={title} tabIndex={-1}>Meet the water flea</h1>
          <p>Minnows eat this water flea, called Daphnia. Watch its legs collect food. Add one arrow to your rule to identify that food.</p>
          <button className="action" disabled={!ready} onClick={() => void trace(3)}>Follow 3 arrows <ArrowRight /></button>
        </>}
        {stop === "Algae" && <>
          <h1 ref={title} tabIndex={-1}>Why do algae matter?</h1>
          <p>The green film on the stones is algae. Water fleas eat algae. Which statement about the heron fits the arrows above?</p>
          <div className="actions">
            <button className="secondary" onClick={() => move("Heron")}>Its food depends on algae</button>
            <button className="secondary" onClick={() => explain("Read the first arrow. The heron eats the minnow. Follow the next two arrows to see how algae help feed it.")}>It eats algae directly</button>
          </div>
        </>}
        {stop === "Heron" && <>
          <h1 ref={title} tabIndex={-1}>You found an indirect link</h1>
          <p>The graph records each meal. Your rule followed three arrows to show that the heron depends on algae. This new view is a <strong>projection</strong>.</p>
          <details className="pair-count" onToggle={e => { if (e.currentTarget.open) end.current?.scrollIntoView({ block: "end" }); }}><summary>Why does the guide count {survey?.links.length} links?</summary>
            <p>Three is the longest path. The guide counts each pair once, starting from every animal.</p>
            <ul>{chain.map((name, i) => counts[i] > 0 && <li key={name}><strong>{names[name]}</strong> reaches {counts[i]}</li>)}</ul>
          </details>
          <p>Next, change the pond itself and compare it with an unchanged pond.</p>
          <div className="actions">
            <button className="action" onClick={() => finish("Experiment")}>Try the experiment <ChevronRight /></button>
            <button className="secondary" onClick={() => finish("Food web")}>Inspect my rule</button>
          </div>
        </>}
      </div>
      <div className="lesson-feedback" ref={end} role="status">{game.busy ? "Following the arrows…" : feedback}</div>
    </section>
  </>;
}
