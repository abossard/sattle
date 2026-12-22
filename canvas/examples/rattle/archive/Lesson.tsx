import { useState } from "react";
import { Check, Lightbulb, RotateCcw } from "lucide-react";
import { printGkql, readGkql } from "../../../src/editor/gkql";
import type { RecordRow } from "./scenes/stage";

type Experiment = {
  title: string; prompt: string; options: string[]; changes: string[]; values: unknown[];
  hint: string; result: string;
};

const practice: Experiment[] = [
  {
    title: "What is in the crates?", prompt: "What should the machine print on the front of each crate?",
    options: ["The crate name", "The contents"], changes: ["fields.columns.contents.ref"], values: ["crate.tag", "crate.contents"],
    hint: "The crew can replace the supplies in the North crate. Its name stays the same.",
    result: "One rule now labels both crates. A projection calculates a new graph. It takes records or another graph as input.",
  },
  {
    title: "Which beads are blue?", prompt: "The codes blue and blue2 mean different colors. How should the gate select blue?",
    options: ["The code is exactly blue", "The code starts with blue", "The code contains blue"],
    changes: ["keep.condition.fn"], values: ["==", "startswith", "contains"],
    hint: "Move to 06:01. Look for a bead with a longer code.", result: "The gate now rejects blue2. In the program, where keeps only rows that pass the test.",
  },
  {
    title: "What does the scale show?", prompt: "One unit weighs two grams. A question mark means the number of units is missing. Give that bead zero mass. How many units should the rule use?",
    options: ["One unit", "Two units", "Zero units"], changes: ["units.columns.amount.args.1.lit"], values: [1, 2, 0],
    hint: "Watch the gold bead. One unit adds two grams to the scale.", result: "The gold bead stays on the scale. The rule supplies zero for the missing number.",
  },
  {
    title: "Which threads should stay?", prompt: "Keep the threads between two blue beads. Which ends must be blue?",
    options: ["Both ends", "At least one end"], changes: ["test.condition.fn"], values: ["and", "or"],
    hint: "Follow a thread from a blue bead to a gold bead. Should that thread stay?", result: "Both ends must pass the test. The program uses and to combine the two conditions.",
  },
  {
    title: "Find the ends of a chain", prompt: "Find the two ends of the chain. How many neighbors does each end bead have?",
    options: ["Two", "One", "None"], changes: ["single.condition.args.1.lit"], values: [2, 1, 0],
    hint: "Start at the middle bead. Count how many threads you can follow from there.", result: "The count finds the ends. A join connects each count to the original bead.",
  },
  {
    title: "How many groups are there?", prompt: "The register draws each thread as an arrow. Which rule finds the whole chain from any bead?",
    options: ["Follow only the arrows", "Follow one thread in either direction", "Follow up to two threads in either direction"],
    changes: ["path.traverse"], values: [
      { from:"a", to:"b", edge:"Thread", direction:"out", min:0, max:2 },
      { from:"a", to:"b", edge:"Thread", direction:"either", min:0, max:1 },
      { from:"a", to:"b", edge:"Thread", direction:"either", min:0, max:2 },
    ],
    hint: "Start at one end. Count the threads between that bead and the other end.", result: "Each start now gives the same group. A broken thread can separate the group into two.",
  },
  {
    title: "Who boards first?", prompt: "Bill has rank 2. Finn has rank 7. The keeper chose Bill for the first trip. Which rule selects his name and rank?",
    options: ["The lowest rank", "The highest rank"], changes: ["choose.aggregates.tag.fn", "choose.aggregates.rank.fn"], values: ["arg_min", "arg_max"],
    hint: "Find the two fish. Compare their ranks. Check the list again when one leaves.", result: "The name and rank come from the same row. The next pet takes an empty place.",
  },
  {
    title: "Count the passengers", prompt: "Each pet has a rank. Which calculation gives the number of pets of each kind?",
    options: ["Add the ranks", "Count the rows"], changes: ["totals.aggregates.total"],
    values: [{ fn: "sum", args: [{ ref: "a.rank" }] }, { fn: "count", args: [] }],
    hint: "A rank of seven belongs to one pet. What does that tell you about the count?", result: "A replacement can change the ranks while the number of pets stays the same.",
  },
  {
    title: "One hare or two?", prompt: "Two boats reported the same tag. The vet says both tags belong to one hare. How should the register use that report?",
    options: ["Accept the match", "Keep the two records separate"], changes: ["vet.link.confidence"], values: [1, .5],
    hint: "Compare the number of hares and the number of printed tags before and after the vet withdraws the match.", result: "The two reports identify one animal only while the vet confirms the match.",
  },
  {
    title: "What does the bird need?", prompt: "Pip, the heron, eats Bill, a fish. Bill eats Gill, a water flea. How far must the rule go to find both food sources for Pip?",
    options: ["One meal", "Up to two meals"], changes: ["meals.traverse.max"], values: [1, 2],
    hint: "Follow one meal to the fish. Then look for the food of the fish.", result: "Gill is an indirect food source for Pip. The rule finds the connection without adding a meal to the records.",
  },
  {
    title: "Who has the book?", prompt: "A return slip arrived after a new loan. Use the dates on the slips. Which event gives the current borrower?",
    options: ["The earliest event", "The latest event"], changes: ["latest.aggregates.borrower.fn"], values: ["arg_min", "arg_max"],
    hint: "Compare the time on each slip with the time the library received it.", result: "The late return slip describes an earlier event. It cannot cancel the later loan.",
  },
  {
    title: "How much did the hive gain?", prompt: "The scale shows the full weight each time. How can you get the change in one hour?",
    options: ["Subtract the first weight from the last", "Add the two weights"], changes: ["change.target.nodes.0.props.gain.fn"], values: ["-", "+"],
    hint: "If both weights were the same, the gain would be zero.", result: "A correction to the last weight changes the gain. The earlier report stays in the archive.",
  },
  {
    title: "When should the lamp change?", prompt: "A speed above 60 counts as high. Play the wind record. Which rule ignores the first gust and changes the lamp at 06:06?",
    options: ["After the first high minute", "After two high minutes", "After three high minutes"], changes: ["limits.values.rows.0.needed"], values: [1, 2, 3],
    hint: "Play the changes. Look for a high reading with a low reading just after it.", result: "The rule keeps the previous count. A low reading stops the sequence.",
  },
  {
    title: "Did the scale stop?", prompt: "At 06:01 the scale showed zero. Its reading expires at 06:04. How long should the recorder keep a reading?",
    options: ["Four minutes", "Three minutes", "One minute"], changes: ["kept.retain.age"], values: ["4m", "3m", "1m"],
    hint: "At 06:04, check the time of the last reading. At 06:05, look for a new zero.", result: "At 06:04 the old reading expires. A new zero at 06:05 ends the gap.",
  },
];

export function Lesson({ number, record, source, change, passed, open, onHint }: {
  number: number; record?: RecordRow; source: string; change: (source:string) => void; passed: boolean;
  open: () => void; onHint: () => void;
}) {
  const task = practice[number];
  const [picked, select] = useState<number>();
  const [hint, reveal] = useState(false);
  const [issue, problem] = useState("");
  const first = number === 0;
  const crate = record?.values;
  function apply(choice:number) {
    try {
      const program = readGkql(source);
      for (const path of task.changes) {
        const [operation, ...fields] = path.split(".");
        const last = fields.pop()!;
        let item: unknown = program.verbs.find(v => v.id === operation);
        for (const field of fields) item = (item as Record<string, unknown>)[field];
        (item as Record<string, unknown>)[last] = task.values[choice];
      }
      change(printGkql(program));
      select(choice);
      problem("");
    } catch { problem("The example has changed. Open the rule to continue or reset its file."); }
  }
  return <div className="lesson">
    <h1>{task.title}</h1>
    {first && !passed && <p>The 06:00 train signal changed from Hold to Clear in the archive. To find out why, start with the cargo from the flooded island.</p>}
    {first && !crate && !passed ?
      <p className="instruction">Open either crate. Compare its contents with the label on the front.</p> :
      passed ? <><p>{task.result}</p>
        {first && <p>Move the clock to 06:01. Check the label when the crew replaces the blankets with tools.</p>}</> :
        <>
          {first && <div className="observation">The <b>{String(crate?.tag)}</b> crate contains <b>{String(crate?.contents)}</b>.</div>}
          <fieldset>
            <legend>{task.prompt}</legend>
            {task.options.map((title, i) => <label key={title} className="answer">
              <input type="radio" name="choice" checked={picked === i} onChange={() => apply(i)}/>
              <span>{String.fromCharCode(65 + i)}</span>
              <b>{title}{first && crate ? " (" + (i ? crate.contents : crate.tag) + ")" : ""}</b>
              {i === picked && <Check size={18}/>}
            </label>)}
          </fieldset>
          {issue && <p className="error" role="alert">{issue}</p>}
          {hint ? <p className="hint">{task.hint}</p> : <button type="button" className="link" onClick={() => { reveal(true); onHint(); }}><Lightbulb/>Show a hint</button>}
        </>}
    {passed && <button type="button" className="link" onClick={open}>See how the rule works</button>}
    {issue && <button type="button" className="link" onClick={open}><RotateCcw/>Open the rule</button>}
  </div>;
}
