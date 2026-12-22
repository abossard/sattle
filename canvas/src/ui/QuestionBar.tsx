// The question that a source starts with, above the graph. "Show me" moves to the revision that answers it and selects the element; the answer is read
// from that revision, so it also shows when the person gets there by hand, with Play or with a link.
import { Button, Text, makeStyles, mergeClasses, tokens } from "@fluentui/react-components";
import { changesOfPatch, propDiff } from "../core/diff";
import type { ElementChange, Entity, Rel } from "../core/model";
import type { Question } from "../source/types";
import { dispatch, useStore } from "../state/store";
import type { StartChoice } from "../state/start-phase";
import { placeActions } from "../state/url";
import { useRevision } from "./common";

const useStyles = makeStyles({
  bar: { display: "flex", alignItems: "center", columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalS, flexWrap: "wrap", padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`, borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  words: { flex: "1 1 280px", display: "grid", rowGap: tokens.spacingVerticalXXS },
  question: { margin: 0, textWrap: "pretty" },
  answer: { textWrap: "pretty", overflowWrap: "anywhere" },
  /** a hidden copy of the longest text keeps its space, so the graph does not move when the answer comes and the button gets a longer label */
  space: { display: "grid", "::before": { content: "attr(data-space)", visibility: "hidden", gridRowStart: 1, gridColumnStart: 1 }, "& > *": { gridRowStart: 1, gridColumnStart: 1 } },
  actions: { display: "flex", columnGap: tokens.spacingHorizontalS },
});

/** Opens all tools, or closes them again behind the question. The button goes away with the press, so the focus moves to the other one. */
export const StartButton = ({ to, size }: { to: StartChoice; size?: "small" }) => (
  <Button size={size} data-start={to} onClick={() => {
    dispatch({ type: "ui/start", choice: to });
    setTimeout(() => document.querySelector<HTMLElement>("[data-start]")?.focus());
  }}>{to === "tools" ? "Open all tools" : "Open the question"}</Button>
);

export function QuestionBar({ question }: { question: Question }) {
  const s = useStyles();
  const rev = useRevision(question.graph);
  const active = useStore((x) => x.activeGraph);
  if (!rev) return null;
  const { history, graph, ws } = rev;
  const answered = active === question.graph && history.revisionAt(history.cursor) === question.revision;
  const patch = history.patches.find((p) => p.to.revision === question.revision)!;
  const { entities, relationships } = changesOfPatch(patch);
  const name = (c: ElementChange<Entity> | ElementChange<Rel>) => graph.label((c.after ?? c.before)!);
  const change = (question.kind === "entity" ? entities : relationships).get(question.id)!;
  const values = propDiff(change.before, change.after).map((d) => `${d.property} ${d.before ?? "no value"} → ${d.after ?? "no value"}`);
  const others = [...entities.values(), ...relationships.values()].filter((c) => c !== change).map(name);
  const also = others.length === 1 ? ` and ${others[0]}` : others.length ? ` and ${others.length} other elements` : "";
  const answer = `The cause is the input ${patch.cause.inputs.join(", ")}. It changed ${name(change)} (${values.join(", ")})${also}.`;
  const move = () => {
    const moment = ws.momentOf(question), state = useStore.getState();
    if (state.view !== "data") dispatch({ type: "ui/view", view: "data" });
    for (const a of placeActions(answered ? moment.before : moment.answer, state)) dispatch(a);
  };
  return (
    <section className={s.bar} aria-label="Question">
      <div className={s.words}>
        <Text as="h2" weight="semibold" size={400} className={s.question}>{question.text}</Text>
        <div role="status" className={mergeClasses(s.answer, s.space)} data-space={answer}>{answered && <Text>{answer}</Text>}</div>
      </div>
      <div className={s.actions}>
        <Button appearance="primary" onClick={move}><span className={s.space} data-space="Go back one step"><span>{answered ? "Go back one step" : "Show me"}</span></span></Button>
        <StartButton to="tools" />
      </div>
    </section>
  );
}
