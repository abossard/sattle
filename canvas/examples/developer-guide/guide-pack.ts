import type { GuidePack } from "../../src/tutorial/lessons";
import { LESSONS } from "./lessons";

export default {
  lessons: LESSONS,
  panel: () => import("./TutorialPanel").then(module => ({ default: module.TutorialPanel })),
} satisfies GuidePack;
