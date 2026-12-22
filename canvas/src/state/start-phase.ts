// How the workspace starts: a closed set of states and a pure transition. A source with a question opens on it with few tools, until the person
// opens all tools. That choice stays for the next visit.
import type { Question } from "../source/types";

export type StartPhase =
  /** the source has no question: all tools are open */
  | { t: "plain" }
  /** the question is open; the filters, the element list and the digests are hidden */
  | { t: "question"; question: Question }
  /** the person opened all tools; the question is closed */
  | { t: "tools"; question: Question };
export type StartChoice = "question" | "tools";
export type StartEvent =
  | { t: "opened"; question: Question | undefined; choice: StartChoice }
  | { t: "choose"; choice: StartChoice };

export function startTransition(p: StartPhase, e: StartEvent): StartPhase {
  switch (e.t) {
    case "opened": return e.question ? { t: e.choice, question: e.question } : { t: "plain" };
    case "choose": return p.t === "plain" ? p : { t: e.choice, question: p.question };
  }
}

const KEY = "sattle-canvas-start";
export function savedStart(): StartChoice {
  try { return localStorage.getItem(KEY) === "tools" ? "tools" : "question"; } catch { return "question"; /* storage unavailable */ }
}
export function saveStart(choice: StartChoice): void { try { localStorage.setItem(KEY, choice); } catch { /* storage unavailable */ } }
