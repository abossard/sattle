import type { GuidePack, Lesson } from "../../src/tutorial/lessons";
import { cases } from "../../../engine/examples/rattle/cases";

export const lessons: Lesson[] = cases.map(({ title, letter, operation }, i) => ({
  id: "rattle-" + i, space: "rattle", module: "rattle", title, goal: letter, graph: "world", projection: "case" + i,
  view: "editor", action: operation, check: "Check answer", prompt: letter, flow: [],
}));

export default {
  lessons, sources: {}, panel: () => import("./Rattle"),
} satisfies GuidePack;
