import { valueText } from "../../../../src/core/model";
import { advance, disturb, morning, stepsPerSecond } from "../../pond/ecosystem";
import { waterSounds } from "../../pond/sound";
import type { PondView } from "../../pond/scene";
import type { Moment, Stage } from "./stage";

function foodPaths(moment: Moment) {
  const { example, graphs } = moment;
  const input = graphs.find(g => g.id === (example ? "list" : "harbor"));
  const result = graphs.find(g => g.id === (example ? "trial" : "foods"));
  const kind = example ? "Pet" : "Species";
  const names = new Map(input?.entities.filter(e => e.type === kind && e.props.tag).map(e => [e.id, valueText(e.props.tag)]));
  const first = [...names].find(([, name]) => name === (example ? "Pip" : "Heron"))?.[0];
  const draft = result?.entities.length || result?.relationships.length ? result : undefined;
  const reaches = draft?.relationships.filter(e => e.type === (example ? "Eats" : "DependsOn"));
  const includesPair = (start: string | undefined, end: string) => !reaches || reaches.some(e => e.source === start && e.target === end);
  const pairs = input?.relationships.filter(e => e.type === "Eats") ?? [];
  const paths: string[][] = [];
  function visit(path: string[]) {
    const at = path.at(-1);
    const direct = pairs.filter(e => e.source === at && names.has(e.target) && !path.includes(e.target)
      && includesPair(first, e.target) && includesPair(at, e.target))
      .sort((a, b) => names.get(a.target)!.localeCompare(names.get(b.target)!));
    if (!direct.length || path.length > 8) paths.push(path);
    else for (const edge of direct) visit([...path, edge.target]);
  }
  if (first) visit([first]);
  return { paths, names, input, draft };
}

const views: Record<string, PondView> = {
  Pip: "Heron", Bill: "Minnow", Finn: "Minnow", Bo: "Minnow", Gill: "Daphnia",
  Heron: "Heron", Perch: "Perch", Minnow: "Minnow", Daphnia: "Daphnia", Midge: "Midge", Algae: "Algae",
};

export async function pond(canvas: HTMLCanvasElement, first: Moment, choose: Stage["choose"]) {
  const { createScene } = await import("../../pond/scene");
  const scene = createScene(canvas, !first.example);
  const world = morning();
  let moment = first, web = foodPaths(first), camera: PondView = "Surface";
  let branch = 0, current: string | undefined, sound: ReturnType<typeof waterSounds> | undefined;
  let last = 0, elapsed = 0, remaining = 0, paused = false, frame = 0;
  let shown: PondView | undefined, width = 0, height = 0, depth = 0;

  function watch(id: string) {
    const name = web.names.get(id);
    if (!name || !Object.hasOwn(views, name)) return;
    current = id;
    camera = views[name];
    if (!web.paths[branch]?.includes(id)) branch = Math.max(0, web.paths.findIndex(path => path.includes(id)));
  }
  function select(id: string) {
    watch(id);
    const graph = web.draft?.entities.some(e => e.id === id) ? web.draft : web.input;
    if (graph) choose(id, graph.id);
  }
  function follow(other: boolean) {
    const path = web.paths[branch];
    if (!path) return;
    const index = current ? path.indexOf(current) : -1;
    if (other && web.paths.length > 1) {
      branch = (branch + 1) % web.paths.length;
      const next = web.paths[branch];
      const fork = next.findIndex((id, i) => id !== path[i]);
      select(next[index >= fork ? fork - 1 : index + 1]);
    } else select(path[(index + 1) % path.length]);
  }
  function touch(event: MouseEvent) {
    const target = scene.animalAt(event.clientX, event.clientY);
    const animal = target && [...web.names].find(([id, name]) => views[name] === target && (!first.example || web.paths[0]?.includes(id)));
    if (animal) select(animal[0]);
    else {
      const position = scene.touch(event.clientX, event.clientY);
      if (position) disturb(world, position.x, position.z, .65);
    }
  }
  canvas.addEventListener("click", touch);
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const delta = paused || !last || document.hidden ? 0 : Math.min(.09, (now - last) / 1000);
    last = now;
    elapsed += delta;
    remaining += delta * stepsPerSecond;
    if (remaining >= 1) { advance(world, Math.floor(remaining)); remaining %= 1; }
    if (!paused || shown !== camera || width !== canvas.width || height !== canvas.height) {
      depth = scene.render(world, camera, elapsed * 1000, false, paused);
      shown = camera;
      width = canvas.width; height = canvas.height;
    }
    sound?.update(depth, !paused && !document.hidden, world);
  }
  frame = requestAnimationFrame(draw);
  const actions = {
    "Watch the heron": () => {
      const root = web.paths[0]?.[0];
      if (root) select(root); else camera = "Heron";
    },
    "Dive": () => { camera = "Underwater"; current = undefined; },
    "Follow the food": () => follow(false),
  };
  return {
    get actions() { return web.paths.length > 1 ? { ...actions, "Other path": () => follow(true) } : actions; },
    update(next: Moment) {
      const changed = next.selected !== moment.selected || next.graph !== moment.graph;
      moment = next;
      web = foodPaths(next);
      if (branch >= web.paths.length) branch = 0;
      if (changed && next.selected) {
        const graph = next.graphs.find(g => g.id === next.graph);
        const edge = graph?.relationships.find(e => e.id === next.selected);
        watch(edge?.target ?? next.selected);
      }
    },
    pause(value: boolean) { paused = value; },
    reset() { camera = "Surface"; current = undefined; branch = 0; },
    audio(value: boolean) { if (value) sound ??= waterSounds(); else { void sound?.close(); sound = undefined; } },
    dispose() { cancelAnimationFrame(frame); canvas.removeEventListener("click", touch); void sound?.close(); scene.dispose(); },
  };
}
