import * as THREE from "three";
import { createWater } from "./water";
import { createHabitat } from "./habitat";
import { createWildlife, daphniaPosition } from "./wildlife";
import { stepsPerSecond, type Encounter, type Pond } from "./ecosystem";

export const views = {
  Surface: [0, 1.07, 4.55, 0, .63, -1, 42],
  Underwater: [0, -.78, 3.35, -.22, -.56, -.6, 48],
  Skylight: [-.27, -.89, 1.94, 1.08, 2.48, -1.4, 67],
  Heron: [.72, .63, 3.16, .9, .55, 0, 39],
  Minnow: [-.23, -.56, 2.22, -.42, -.53, .17, 38],
  Daphnia: [-.34, -.59, 1.504, -.34, -.59, 1.49, 42],
  Algae: [-.36, -.91, 2.42, -.92, -1.6, .69, 48],
} as const;
export type View = keyof typeof views;
export type PondView = View | "Perch" | "Midge";

export function createScene(canvas: HTMLCanvasElement, backwater = false) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .035, 180);
  const habitat = createHabitat(scene);
  const wildlife = createWildlife(scene, backwater);
  const water = createWater(scene, renderer);
  const focal = new THREE.Vector3(), gaze = new THREE.Vector3(), pointer = new THREE.Vector3();
  let view: PondView = "Surface";
  let offset = 0, previous = 0;
  let start = 0, current: number[] = [...views.Surface], origin = current;
  const resize = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio, Math.sqrt(2_300_000 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  return {
    render(pond: Pond | Encounter["frames"][number], next: PondView, now: number, guide = false, reviewing = false, below?: { aimX: number; aimZ: number }, lesson = false) {
      if (next !== view) {
        origin = current;
        view = next;
        start = now;
      }
      if (reviewing) { start = 0; offset = 0; }
      const t = pond.tick / stepsPerSecond;
      const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : backwater ? 1250 : 2900;
      const u = start === 0 ? 1 : THREE.MathUtils.smootherstep(now - start, 0, duration);
      const portrait = THREE.MathUtils.smoothstep(1 / camera.aspect, 1, 1.9);
      const school = pond.school;
      wildlife.update(t, pond.heron, pond.fish, pond.plankton);
      const goal: readonly number[] = view === "Surface" ? [0, 1.07, 4.55, .8 * portrait, .63 - .21 * portrait, -1, 42]
        : view === "Minnow" ? [school.x * .14, school.y, 2.29, school.x, school.y, school.z, 38]
        : view === "Heron" ? [.72, .63, 3.16 + .81 * portrait, .9 - .09 * portrait, .55, 0, 39 + 5 * portrait]
        : view === "Underwater" ? [school.x * .68 * portrait, -.78, 3.35, school.x * (.45 + .55 * portrait), -.56, -.6, 48]
        : view === "Perch" || view === "Midge" || backwater && view === "Algae" ? wildlife.closeUp(view, portrait)
        : view !== "Daphnia" ? views[view] : (() => {
        const f = daphniaPosition(0, t, focal);
        return [f.x, f.y, f.z + .014, f.x, f.y, f.z, 42];
      })();
      current = origin.map((v, i) => THREE.MathUtils.lerp(v, goal[i], u));
      const [x, y, z, tx, ty, tz, fov] = current;
      const drift = THREE.MathUtils.smoothstep(view === "Perch" ? Math.hypot(x - tx, z - tz) : z - tz, .02, 1);
      camera.near = .001 + .034 * drift;
      camera.position.set(x + drift * .024 * Math.sin(t * .19), y + drift * .007 * Math.sin(t * .37), z);
      camera.fov = fov + 9 * portrait;
      camera.updateProjectionMatrix();
      camera.lookAt(gaze.set(tx, ty + drift * .012 * Math.sin(.25 * t), tz));
      const width = canvas.clientWidth;
      const occupied = (guide || lesson) && width > 760 && view !== "Surface" ? Math.min(.49, 455 / width) : 0;
      const centre = occupied * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5)) * camera.aspect;
      offset += (Math.atan(centre) - offset) * (duration === 1 ? 1 : 1 - Math.exp(-(now - previous) / 460));
      previous = now;
      camera.rotateY(offset);
      if (lesson && width <= 760) camera.rotateX(-.105);
      if (below) {
        camera.position.set(below.aimX - .12, -.29, below.aimZ + 1.16 + .32 * portrait);
        camera.fov = 38;
        camera.updateProjectionMatrix();
        camera.lookAt(below.aimX, -.1, below.aimZ);
      }
      habitat.update(t, camera, pond.algae);
      water.render(camera, t, pond.wakes, pond.rain);
      return camera.position.y;
    },
    animalAt(clientX: number, clientY: number) {
      const box = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.layers.enableAll();
      ray.setFromCamera(new THREE.Vector2(2 * (clientX - box.left) / box.width - 1, 1 - 2 * (clientY - box.top) / box.height), camera);
      return wildlife.animalAt(ray);
    },
    touch(clientX: number, clientY: number) {
      const box = canvas.getBoundingClientRect();
      pointer.set(2 * (clientX - box.left) / box.width - 1, 1 - 2 * (clientY - box.top) / box.height, .5)
        .unproject(camera).sub(camera.position).normalize();
      const distance = -camera.position.y / pointer.y;
      if (distance <= 0 || distance > 14) return;
      const pt = pointer.multiplyScalar(distance).add(camera.position);
      return { x: pt.x, z: pt.z };
    },
    dispose() {
      observer.disconnect();
      water.dispose();
      wildlife.dispose();
      habitat.dispose();
      renderer.dispose();
    },
  };
}
