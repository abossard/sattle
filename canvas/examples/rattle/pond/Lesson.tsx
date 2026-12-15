import { ArrowLeft, ArrowRight, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chain } from "../../../../engine/examples/rattle/pond";
import { pondName } from "./glossary";
import { checkFood } from "./projection";
import type { Visit } from "./visit";
import type { Page } from "./Fieldbook";

export type Stop = "Surface" | "Minnow" | "Daphnia" | "Algae" | "Heron";
const order: Stop[] = ["Surface", "Minnow", "Daphnia", "Algae", "Heron"];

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

  const trace = async (food: typeof chain[number]) => {
    if (!ready) return;
    explain("");
    const hunter = chain[reached];
    const meal = survey.meals.some(m => m.hunter === hunter && m.food === food);
    const limit = meal ? reached + 1 : Math.max(1, reached);
    const found = await game.traceMeal(limit);
    if (!found) return;
    if (!meal && hunter === "Minnow" && food === "Algae") {
      explain("Small fish eat a tiny animal. Algae are not animals. Try again.");
      return;
    }
    if (!meal || !found.links.some(l => l.hunter === "Heron" && l.food === food)) {
      explain("The rule did not find this food. Check the food web in the guide.");
      return;
    }
    if (limit === 3 && (await checkFood(found)).issue) {
      explain("Some food links are missing. Open the food web to check the rule.");
      return;
    }
    move(food);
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
        {i > 0 && <span>eats<ArrowRight /></span>}<strong>{pondName(animal)}</strong>
      </div>)}
    </div>
    <section className="lesson" aria-label="Guided lesson">
      <div className="eyebrow">{step > 0 ? <button aria-label="Previous lesson step" disabled={!ready} onClick={() => void back()}><ArrowLeft /></button> : <i />}
        {step === 4 ? "Lesson complete" : "First lesson · " + (step + 1) + " of 4"}
      </div>
      <div key={stop} className="prompt">
        {stop === "Surface" && <>
          <h1 ref={title} tabIndex={-1}>What does the heron need?</h1>
          <p>The heron catches small fish. Find out what the fish eat and where their food comes from.</p>
          <button className="action" disabled={!ready} onClick={() => void trace("Minnow")}>
            {ready ? "Watch a small fish" : "Connecting to the pond…"}<ArrowRight />
          </button>
        </>}
        {stop === "Minnow" && <>
          <h1 ref={title} tabIndex={-1}>What do small fish eat in this pond?</h1>
          <p>The fish catch tiny animals that swim. Water fleas are tiny animals. Algae float in the water.</p>
          <div className="actions">
            <button className="secondary" disabled={!ready} onClick={() => void trace("Algae")}>They eat algae.</button>
            <button className="secondary" disabled={!ready} onClick={() => void trace("Daphnia")}>They eat water fleas.</button>
          </div>
        </>}
        {stop === "Daphnia" && <>
          <h1 ref={title} tabIndex={-1}>What do water fleas eat?</h1>
          <p>Small fish eat water fleas. Watch how this water flea uses its legs to collect food from the water.</p>
          <button className="action" disabled={!ready} onClick={() => void trace("Algae")}>Find their food <ArrowRight /></button>
        </>}
        {stop === "Algae" && <>
          <h1 ref={title} tabIndex={-1}>Does the heron need algae?</h1>
          <p>Water fleas eat algae that float in the water. Small fish eat the water fleas. Look at the whole food chain.</p>
          <div className="actions">
            <button className="secondary" onClick={() => move("Heron")}>Yes. Its food depends on algae.</button>
            <button className="secondary" onClick={() => explain("Small fish eat water fleas. Without algae, the water fleas lose their food. Try again.")}>No. It eats small fish.</button>
          </div>
        </>}
        {stop === "Heron" && <>
          <h1 ref={title} tabIndex={-1}>The heron needs algae indirectly.</h1>
          <p>The heron eats small fish. The fish need water fleas, and the water fleas need algae.</p>
          <p>Your rule follows food links to make a graph of direct and indirect needs. Sattle calls this calculation a <strong>projection</strong>.</p>
          <details className="pair-count" onToggle={e => { if (e.currentTarget.open) end.current?.scrollIntoView({ block: "end" }); }}><summary>Why does the rule find {survey?.links.length} links?</summary>
            <p>The longest path has three links. The rule counts each food source once for each animal.</p>
            <p>The heron has {counts[0]} food sources. Small fish have {counts[1]}. Water fleas have {counts[2]}.</p>
          </details>
          <p>Now you can add nutrients to one pond and compare it with an unchanged pond.</p>
          <div className="actions">
            <button className="action" onClick={() => finish("Experiment")}>Try the experiment <ChevronRight /></button>
            <button className="secondary" onClick={() => finish("Food web")}>Inspect my rule</button>
          </div>
        </>}
      </div>
      <div className="lesson-feedback" ref={end} role="status">{game.busy ? "Sattle is checking the food chain." : feedback}</div>
    </section>
  </>;
}
