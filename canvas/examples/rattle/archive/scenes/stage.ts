import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { ResultGraph } from "../Result";

export type Point = [number, number, number];
export type Surface = number | THREE.Material;
export type RecordRow = { source: string; key: string; received?: string; values?: Record<string, string | number> };
export type Moment = {
  number: number; example: boolean; index: number; time: string;
  records: RecordRow[]; changes: RecordRow[];
  graphs: ResultGraph[]; graph: string; selected?: string;
};
export type Stage = {
  scene: THREE.Scene; root: THREE.Group; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer;
  view: (eye: Point, target: Point, fov?: number) => void;
  pick: (object: THREE.Object3D, action: () => void) => void;
  choose: (id: string, graph?: string) => void;
  record: (source: string, key: string) => void;
};
export type Exhibit = {
  update: (moment: Moment) => void;
  frame: (time: number, delta: number) => void;
  actions?: Record<string, () => void>;
  dispose?: () => void;
};

export function createStage(canvas: HTMLCanvasElement, build: (stage: Stage, first: Moment) => Exhibit,
  first: Moment, choose: Stage["choose"], record: Stage["record"]) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdcd4bd);
  const studio = new RoomEnvironment();
  const lightMap = new THREE.PMREMGenerator(renderer);
  const room = lightMap.fromScene(studio, .04);
  studio.dispose();
  lightMap.dispose();
  scene.environment = room.texture;
  scene.environmentIntensity = .36;
  const root = new THREE.Group();
  const sunlight = new THREE.DirectionalLight(0xffebcb, 2.4);
  sunlight.position.set(5, 10, 6);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  sunlight.shadow.normalBias = .008;
  sunlight.shadow.bias = -.00012;
  Object.assign(sunlight.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: .05, far: 40 });
  sunlight.shadow.camera.updateProjectionMatrix();
  scene.add(root, sunlight, new THREE.HemisphereLight(0xfff9ed, 0xc7b89e, 1.8));
  const camera = new THREE.PerspectiveCamera(38, 1, .025, 260);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.dampingFactor = .11;
  controls.maxPolarAngle = Math.PI * .497;
  controls.rotateSpeed = .6;
  let angle = 38, changed = true;
  function resize() {
    changed = true;
    const width = Math.max(canvas.clientWidth, 1), height = Math.max(canvas.clientHeight, 1);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2_400_000 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const half = THREE.MathUtils.degToRad(angle / 2);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) * Math.max(1, 1.52 / camera.aspect)));
    camera.updateProjectionMatrix();
  }
  const view = (eye: Point, target: Point, field = 38) => {
    camera.position.set(...eye);
    controls.target.set(...target);
    const distance = camera.position.distanceTo(controls.target);
    controls.minDistance = distance * .32;
    controls.maxDistance = distance * 1.75;
    controls.update();
    controls.saveState();
    angle = field;
    resize();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const picks = new WeakMap<THREE.Object3D, () => void>();
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  const start = new THREE.Vector2();
  const hit = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect();
    point.set(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height);
    ray.setFromCamera(point, camera);
    for (const { object } of ray.intersectObjects(root.children, true)) {
      let action;
      for (let item: THREE.Object3D | null = object; item; item = item.parent) {
        if (!item.visible) { action = undefined; break; }
        action ??= picks.get(item);
      }
      if (action) return action;
    }
  };
  const press = (event: PointerEvent) => start.set(event.clientX, event.clientY);
  const release = (event: PointerEvent) => {
    if (event.isPrimary && event.button === 0 && Math.hypot(start.x - event.clientX, start.y - event.clientY) < 5)
      hit(event)?.();
  };
  const hover = (event: PointerEvent) => {
    canvas.style.cursor = event.buttons ? "grabbing" : hit(event) ? "pointer" : "grab";
  };
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointermove", hover);
  const exhibit = build({ scene, root, camera, renderer, view, choose, record, pick: (item, action) => picks.set(item, action) }, first);
  let paused = false, previous = 0, seconds = 0, frame = 0;
  controls.addEventListener("change", () => { changed = true; });
  const render = (now: number) => {
    frame = requestAnimationFrame(render);
    if (document.hidden || !canvas.clientWidth || !canvas.clientHeight) { previous = 0; return; }
    const delta = previous && !paused ? Math.min(.08, (now - previous) / 1000) : 0;
    previous = now;
    seconds += delta;
    controls.update();
    if (paused && !changed) return;
    exhibit.frame(seconds, delta);
    renderer.render(scene, camera);
    changed = false;
  };
  frame = requestAnimationFrame(render);
  return {
    get actions() { return exhibit.actions ?? {}; },
    update(moment: Moment) { exhibit.update(moment); changed = true; },
    pause(value: boolean) { paused = value; changed = true; },
    reset() { controls.reset(); changed = true; },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointermove", hover);
      exhibit.dispose?.();
      scene.traverse(item => {
        if (item instanceof THREE.Light) item.dispose();
        if (item instanceof THREE.Mesh || item instanceof THREE.Line || item instanceof THREE.Points || item instanceof THREE.Sprite) {
          item.geometry.dispose();
          for (const material of Array.isArray(item.material) ? item.material : [item.material]) {
            for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
            material.dispose();
          }
        }
      });
      room.dispose();
      renderer.dispose();
    },
  };
}
