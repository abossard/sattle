import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { valueText, type Entity } from "../../../../src/core/model";
import type { Exhibit, Moment, Point, Stage } from "./stage";

const { sin, cos, exp, min, max, PI } = Math;
const turn = 2 * PI;
const rise = THREE.MathUtils.smootherstep;
const value = (item: Entity | undefined, name: string) => item?.props[name] ? valueText(item.props[name]) : "";
const tag = (item?: Entity) => value(item, "tag");
const outputName = (moment: Moment) => moment.example ? moment.number ? "trial" : "copy"
  : ["register", "oxygen", "weights", "bonds", "water", "molecules"][moment.number];
const result = (moment: Moment) => moment.graphs.find(graph => graph.id === outputName(moment));

function texture(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  paint(sheet.getContext("2d")!);
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function workshop(stage: Stage) {
  for (const light of stage.scene.children) {
    if (light instanceof THREE.HemisphereLight) light.intensity = .74;
    if (light instanceof THREE.DirectionalLight) {
      light.position.set(6, 8, 4);
      light.intensity = 2.16;
    }
  }
  let seed = 38419;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const finish = (color: number, roughness = .52, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const brass = finish(0xe5ae58, .28, .72), bronze = finish(0x865129, .44, .62), copper = finish(0xcf6842, .32, .66);
  const iron = finish(0x263a3a, .38, .58), enamel = finish(0x15504c, .28, .28), steel = finish(0x889695, .33, .76);
  const cream = finish(0xf4ddac), leather = finish(0x753421), graphite = finish(0x252324);
  const grain = texture(1024, 256, context => {
    context.fillStyle = "#ecc08d";
    context.fillRect(0, 0, 1024, 256);
    for (let line = 0; line < 2300; line++) {
      const start = random() * 1600 - 600, length = random() * 680, height = random() * 282 - 13;
      context.beginPath();
      for (let x = start; x <= start + length; x += 5) {
        const distance = x - 296;
        const knot = 21 * Math.tanh((height - 119) / 9) * exp(-distance * distance / 16000 - ((height - 119) ** 2) / 3300);
        context.lineTo(x, height + knot + 3 * sin(x * .013 + height * .028) + 2 * sin(x * .024 + height * .07) + random());
      }
      context.lineWidth = .4 + random() ** 5 * 3.3;
      context.strokeStyle = random() < .41 ? "rgba(255,250,208,.22)" : "rgba(76,30,9,.18)";
      context.stroke();
    }
  });
  const timber = (color: number) => new THREE.MeshStandardMaterial({ color, map: grain, roughness: .66 });
  const walnut = timber(0x966448), oak = timber(0xf4c192), pine = timber(0xffecd4), teak = timber(0xb77c5b);
  const unit = new THREE.BoxGeometry(), globe = new THREE.SphereGeometry(1, 32, 20), stud = new THREE.SphereGeometry(1, 12, 8);
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 32), pin = new THREE.CylinderGeometry(1, 1, 1, 12);
  const shapes = new Map<string, THREE.BufferGeometry>();
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  };
  function mesh(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const object = new THREE.Mesh(shape, material);
    object.receiveShadow = true;
    object.castShadow = !material.transparent;
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function box(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number, radius = 0) {
    if (!radius) {
      const block = mesh(parent, unit, material, x, y, z);
      block.scale.set(width, height, depth);
      return block;
    }
    const key = [width, height, depth, radius].join("/");
    if (!shapes.has(key)) shapes.set(key, new RoundedBoxGeometry(width, height, depth, radius < .075 ? 1 : 2, radius));
    return mesh(parent, shapes.get(key)!, material, x, y, z);
  }
  function ball(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, radius: number) {
    const object = mesh(parent, radius < .115 ? stud : globe, material, x, y, z);
    if (radius < .055) object.castShadow = false;
    object.scale.setScalar(radius);
    return object;
  }
  function cylinder(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, radius: number, height: number) {
    const shaftPart = mesh(parent, radius < .085 ? pin : shaft, material, x, y, z);
    if (radius < .035) shaftPart.castShadow = false;
    shaftPart.scale.set(radius, height, radius);
    return shaftPart;
  }
  function rod(parent: THREE.Object3D, material: THREE.Material, start: Point, end: Point, radius: number) {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const middle = from.clone().lerp(to, .5);
    const object = cylinder(parent, material, middle.x, middle.y, middle.z, radius, from.distanceTo(to));
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    return object;
  }
  function ring(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number, radius: number, thickness: number) {
    const key = "ring/" + radius + "/" + thickness;
    if (!shapes.has(key)) shapes.set(key, new THREE.TorusGeometry(radius, thickness, 8, radius < .3 ? 24 : 48));
    const rim = mesh(parent, shapes.get(key)!, material, x, y, z);
    if (thickness < .025) rim.castShadow = false;
    rim.rotation.x = PI / 2;
    return rim;
  }
  const shade = texture(128, 128, context => {
    const shadow = context.createRadialGradient(64, 64, 8, 64, 64, 64);
    shadow.addColorStop(0, "rgba(25,8,3,.89)");
    shadow.addColorStop(.58, "rgba(25,8,3,.38)");
    shadow.addColorStop(1, "rgba(25,8,3,0)");
    context.fillStyle = shadow;
    context.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
  function contact(parent: THREE.Object3D, x: number, y: number, z: number, width: number, depth: number) {
    const object = mesh(parent, new THREE.PlaneGeometry(width, depth), shadow, x, y + .003, z);
    object.rotation.x = -PI / 2;
    return object;
  }
  function plate(parent: THREE.Object3D, position: Point, width: number, height: number, dark = false, slope = .4) {
    const mount = group(parent, ...position);
    mount.rotation.x = -slope;
    box(mount, dark ? brass : bronze, 0, 0, -.026, width + .055, height + .055, .052, .023);
    const pixels = 512, lines = Math.max(80, Math.round(pixels * height / width));
    const map = texture(pixels, lines, () => {});
    const sign = mesh(mount, new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, roughness: .68 }), 0, 0, .004);
    sign.castShadow = false;
    const context = (map.image as HTMLCanvasElement).getContext("2d")!;
    let previous = "";
    function print(word: string, heading = "") {
      const key = heading + "\n" + word;
      if (previous === key) return;
      previous = key;
      context.fillStyle = dark ? "#123d3b" : "#ffe8b7";
      context.fillRect(0, 0, pixels, lines);
      context.strokeStyle = dark ? "#deb572" : "#8e5a35";
      context.lineWidth = 3;
      context.strokeRect(7, 7, pixels - 14, lines - 14);
      context.textAlign = "center";
      context.textBaseline = "middle";
      if (heading) {
        context.fillStyle = dark ? "#f0c37f" : "#984a2d";
        context.font = "bold " + lines * .25 + "px system-ui";
        context.fillText(heading, pixels / 2, lines * .27, pixels - 40);
      }
      context.fillStyle = dark ? "#fff0cf" : "#142a2b";
      context.font = "bold " + lines * (heading ? .47 : .61) + "px " + (/\d|^[A-Z]+$/.test(word) ? "system-ui" : "Georgia, serif");
      context.fillText(word.slice(0, 34), pixels / 2, lines * (heading ? .68 : .53), pixels - 40);
      map.needsUpdate = true;
    }
    return { mount, print };
  }

  const room = group(stage.root);
  for (let row = -5; row <= 6; row++)
    box(room, [teak, walnut, teak, teak][(row + 6) % 4], 0, -.104, row * 1.14, 32, .21, 1.14, .018);
  box(room, walnut, 0, 4, -5.29, 34, 8.8, .4);
  const sky = texture(1024, 512, context => {
    const light = context.createLinearGradient(0, 0, 0, 512);
    light.addColorStop(0, "#7fbace");
    light.addColorStop(.75, "#ffebbd");
    light.addColorStop(1, "#ffce8c");
    context.fillStyle = light;
    context.fillRect(0, 0, 1024, 512);
    context.filter = "blur(6px)";
    for (let line = 0; line < 4; line++) {
      context.fillStyle = ["#bdc1b4", "#829897", "#567675", "#405852"][line];
      context.beginPath();
      for (let x = -4; x <= 1030; x++) {
        const horizon = 248 + line * 92 + sin(x * .013 + line * 2.3) * 39 + 20 * cos(x * .024) + 6 * sin(x * .095);
        context.lineTo(x, horizon - random() * (4 + 8 * line));
      }
      context.lineTo(1030, 530);
      context.lineTo(-4, 530);
      context.fill();
    }
  });
  mesh(room, new THREE.PlaneGeometry(13.2, 5.7), new THREE.MeshBasicMaterial({ map: sky }), 0, 3.86, -5.05).castShadow = false;
  for (const x of [-6.6, -4.3, -2.1, 0, 2.1, 4.3, 6.6]) box(room, walnut, x, 3.84, -4.98, .11, 5.72, .12);
  for (const y of [.95, 3.65, 6.68]) box(room, walnut, 0, y, -4.96, 13.5, .14, .18);
  box(room, oak, 0, .92, -4.87, 14, .15, .74, .045);
  const glass = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 view, surface;
      void main() {
        vec4 point = modelViewMatrix * vec4(position, 1.);
        view = -point.xyz;
        surface = normalMatrix * normal;
        gl_Position = projectionMatrix * point;
      }
    `,
    fragmentShader: `
      varying vec3 view, surface;
      void main() {
        vec3 eye = normalize(view);
        vec3 normal = normalize(surface);
        vec3 reflection = reflect(-eye, normal);
        float fresnel = .04 + .96 * pow(1. - clamp(dot(normal, eye), 0., 1.), 5.);
        float longitude = atan(reflection.x, reflection.z);
        float window = (1. - smoothstep(.09, .135, abs(longitude + 1.52)))
          + .64 * (1. - smoothstep(.008, .038, abs(longitude + 1.294)));
        float glint = (1. - smoothstep(.025, .06, abs(longitude - 1.94))) * .46;
        float light = (window + glint) * (1. - smoothstep(.58, .83, abs(reflection.y)));
        gl_FragColor = vec4(.44 + light, .8 + light, .87 + light, min(.88, fresnel + light * .49));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const liquids = [finish(0x3d8e85, .19), finish(0xc88634, .23), finish(0x943e22, .27)];
  for (const [x, height, size, color] of [[-5.47, 2.74, .65, 0], [-4.44, 1.73, .44, 1], [-6.52, 2.14, .47, 2], [5.74, 2.35, .49, 1]]) {
    const bottle = group(room, x, 0, -2.83 + random() * .75);
    const profile = [[.01, .01], [.92, .01], [1, .04], [1, .62], [.92, .68], [.5, .76], [.43, .82], [.43, .91], [.51, .92], [.51, .95], [.37, .96]];
    mesh(bottle, new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius * size, y * height)), 32), glass, 0, 0, 0);
    cylinder(bottle, liquids[color], 0, height * .28, 0, size * .97, height * .52);
    ring(bottle, brass, 0, height * .94, 0, .48 * size, .024);
    cylinder(bottle, oak, 0, height * .97, 0, .38 * size, .13 * height);
    contact(bottle, 0, 0, 0, size * 3.6, size * 3.6);
  }
  for (const [i, cover] of [leather, enamel, bronze].entries()) {
    const book = group(room, 4.35, .16 + i * .31, -2.22);
    book.rotation.y = .19 * i - .21;
    box(book, cream, 0, 0, 0, 1.9, .27, 1.42, .038);
    for (const y of [-.132, .132]) box(book, cover, 0, y, 0, 1.99, .043, 1.48, .02);
    box(book, cover, 0, 0, .71, 2, .3, .15, .06);
    for (const x of [-.8, -.73, .73, .8]) box(book, brass, x, 0, .787, .024, .25, .011);
  }
  const dust = new Float32Array(110 * 3);
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = random() * 13 - 6.5;
    dust[i + 1] = random() * 6;
    dust[i + 2] = random() * 5 - 3;
  }
  const motes = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dust, 3)),
    new THREE.PointsMaterial({ color: 0xffeed5, transparent: true, opacity: .4, size: .015, depthWrite: false }));
  stage.root.add(motes);
  const light = new THREE.DirectionalLight(0xffdb9a, .98);
  light.position.set(-5, 5, -4);
  stage.root.add(light);
  return { brass, bronze, copper, enamel, iron, steel, cream, leather, graphite, walnut, oak, pine, teak, glass, motes,
    group, mesh, box, rod, ring, ball, cylinder, contact, plate, finish };
}

type Workshop = ReturnType<typeof workshop>;

function shippingDesk(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { box, group, rod, ring, ball, cylinder, contact, plate, finish, brass, bronze, copper, enamel, iron, graphite,
    oak, pine, teak, leather, cream, steel } = tools;
  stage.view([-.51, 7.04, 9.45], [0, 1.54, .18], 32.8);
  const desk = group(stage.root);
  contact(desk, 0, 0, .16, 11, 5.7);
  box(desk, iron, 0, .085, .23, 8.39, .15, 2.85, .06);
  for (const z of [-1.17, 1.59]) box(desk, brass, 0, .205, z, 8.38, .078, .08);
  for (let i = -14; i <= 14; i++) cylinder(desk, steel, i * .28, .175, .21, .113, 2.68).rotation.x = PI / 2;
  const navy = finish(0x192e43, .8);
  const weave = texture(512, 512, context => {
    context.fillStyle = "#ebdac7";
    context.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2; i++) {
      for (let stripe = 0; stripe < 512; stripe += 64) {
        context.fillStyle = stripe % 128 ? "#2a172340" : "#24181725";
        context.fillRect(stripe, 0, 27, 512);
        context.fillStyle = "#fffdda96";
        context.fillRect(stripe + 38, 0, 3, 512);
      }
      context.translate(512, 0);
      context.rotate(PI / 2);
    }
    context.fillStyle = "#201c1740";
    for (let y = 0; y < 512; y += 4)
      for (let x = (y / 2) % 4; x < 512; x += 4) context.fillRect(x, y, 2, 2);
  });
  const wool = [0xd6452d, 0xffc564, 0x27a09b].map(color =>
    new THREE.MeshStandardMaterial({ color, map: weave, roughness: .94, bumpMap: weave, bumpScale: .023 }));
  const carrier = group(desk, 0, .36, 1.78);
  box(carrier, enamel, 0, 0, 0, .63, .52, .43, .06);
  const piston = group(carrier, 0, 0, 0);
  cylinder(piston, brass, 0, -.22, 0, .115, .5);
  box(piston, bronze, 0, .17, 0, .45, .42, .35, .048);
  cylinder(piston, copper, 0, .18, -.19, .155, .61).rotation.x = PI / 2;
  cylinder(piston, brass, 0, .18, .186, .125, .057).rotation.x = PI / 2;
  const wheel = ring(carrier, brass, 0, .01, .25, .2, .033);
  wheel.rotation.x = 0;
  for (const x of [-1, 1]) {
    const stop = group(desk, x * 4.1, .18, 1.8);
    box(stop, bronze, 0, 0, 0, .21, .36, .42, .04);
    ball(stop, brass, 0, .21, 0, .11);
  }
  for (const y of [.14, .26]) rod(desk, bronze, [-4.08, y, 1.8], [4.08, y, 1.8], .042);
  let moment = first, clock = 0, started = -8, location = 0;
  const crates = [-1, 1].map((side, index) => {
    const crate = group(desk, side * 1.96, .29, .2);
    const lid = group(crate, 0, 1.38, -1.15);
    const width = 3.44, depth = 2.31;
    box(crate, teak, 0, .07, 0, width - .08, .115, depth - .05);
    for (const sign of [-1, 1]) {
      for (let plank = 0; plank < 4; plank++) {
        const timber = [oak, pine, oak, oak][plank];
        box(crate, timber, 0, .19 + plank * .337, sign * 1.105, width - .025, .333, .104, .018);
        const end = box(crate, timber, sign * 1.65, .19 + plank * .337, 0, depth - .23, .332, .105, .016);
        end.rotation.y = PI / 2;
      }
      for (const edge of [-1, 1]) {
        box(crate, pine, sign * 1.626, .69, edge * 1.15, .21, 1.37, .12, .016);
        box(crate, bronze, sign * 1.29, .69, edge * 1.16, .146, 1.37, .052, .012);
        for (const y of [.14, .68, 1.2]) ball(crate, brass, sign * 1.29, y, edge * 1.193, .042);
        box(crate, iron, sign * 1.62, edge < 0 ? .108 : 1.274, 1.214, .261, .185, .042, .014);
        ball(crate, steel, sign * 1.62, edge < 0 ? .108 : 1.274, 1.242, .041);
      }
      box(lid, teak, sign * 1.29, -.048, 1.14, .184, .101, 2.25, .017);
      box(lid, bronze, sign * 1.29, .162, 1.16, .151, .039, 2.325, .019);
      rod(crate, brass, [sign * 1.29 - .19, 1.369, -1.15], [sign * 1.29 + .19, 1.369, -1.15], .06);
    }
    for (let plank = 0; plank < 6; plank++)
      box(lid, plank % 3 ? oak : pine, 0, .073, .197 + .386 * plank, width, .148, .38, .022);
    const painted = plate(lid, [0, .169, 1.03], 2.14, .74, true, PI / 2);
    const printed = plate(crate, [0, .695, 1.222], 2.26, .78, false, .075);
    const actual = plate(lid, [0, -.029, 1.52], 2.21, 1.03, true, -PI / 2);
    for (const x of [-.26, .26]) rod(lid, bronze, [x, .14, 2.003], [x, .306, 2.003], .035);
    rod(lid, brass, [-.29, .304, 2.003], [.29, .304, 2.003], .048);
    const blankets = group(crate);
    for (let layer = 0; layer < 4; layer++) {
      const blanket = group(blankets, -.32, .295 + layer * .305, 0);
      blanket.rotation.y = layer % 2 ? -.026 : .018;
      box(blanket, wool[layer % 3], 0, 0, 0, 2.29, .325, 1.87, .15);
      for (const x of [-.815, -.757, .757, .815]) box(blanket, cream, x, .163, 0, .029, .006, 1.63);
    }
    for (let layer = 0; layer < 2; layer++) {
      const y = .468 + layer * .63;
      cylinder(blankets, wool[(layer + 1) % 3], 1.17, y, 0, .306, 1.89).rotation.x = PI / 2;
      for (const z of [-.5, .5]) ring(blankets, cream, 1.17, y, z, .305, .021).rotation.x = 0;
    }
    const boots = group(crate);
    for (const sign of [-1, 1]) {
      const boot = group(boots, .67 * sign, .239, -.12);
      boot.rotation.y = .32 * sign;
      box(boot, graphite, 0, .122, .14, .84, .18, 1.71, .09);
      box(boot, leather, 0, .337, .21, .826, .37, 1.53, .18);
      ball(boot, leather, 0, .412, .603, .4).scale.y = .243;
      box(boot, leather, 0, .78, -.306, .79, .95, .852, .185);
      cylinder(boot, bronze, 0, 1.196, -.304, .42, .125);
      cylinder(boot, graphite, 0, 1.263, -.304, .325, .035);
      for (let lace = 0; lace < 4; lace++) for (const side of [-1, 1]) {
        const y = .58 + lace * .136;
        rod(boot, cream, [side * .20, y, .12], [-side * .2, y + .114, .12], .023);
        ball(boot, brass, side * .2, y, .12, .045);
      }
    }
    const kit = group(crate);
    box(kit, navy, 0, .54, 0, 3.15, .74, 1.95, .06);
    for (const z of [-.47, .44]) {
      const hammer = group(kit, -.07, 1.098, z);
      hammer.rotation.y = z > 0 ? -.12 : PI - .065;
      rod(hammer, oak, [-1.38, 0, 0], [.95, 0, 0], .106);
      box(hammer, steel, .94, .021, 0, .47, .372, .981, .073);
      for (const end of [-.489, .489]) cylinder(hammer, iron, .94, .021, end, .183, .08).rotation.x = PI / 2;
    }
    const state = { crate, lid, printed, actual, painted, blankets, boots, kit,
      key: index ? "South" : "North", name: index ? "South" : "North", open: false, angle: 0, speed: 0, loaded: false, shift: 0 };
    return state;
  });
  const toggle = (crate: typeof crates[number], open = !crate.open) => {
    if (!crate.loaded) return;
    crate.open = open;
    stage.record("CrateRow", crate.key);
    const label = result(moment)?.entities.find(item => tag(item) === crate.name);
    if (label) stage.choose(label.id, outputName(moment));
  };
  for (const crate of crates) stage.pick(crate.crate, () => toggle(crate));
  const stamp = () => { started = clock; location = carrier.position.x; };
  stage.pick(carrier, stamp);
  function update(next: Moment) {
    const reset = next.index !== moment.index;
    const rows = next.records.filter(row => row.source === "CrateRow");
    let changed = false;
    const output = result(next);
    for (const crate of crates) {
      const row = rows.find(r => r.values?.tag === crate.name);
      const previous = crate.loaded;
      crate.loaded = !!row;
      if (!row) {
        crate.open = false;
        if (!previous && next === first) crate.shift = 7;
        continue;
      }
      const name = String(row.values?.tag ?? row.key);
      const contents = row.values?.contents;
      const label = value(output?.entities.find(e => tag(e) === name), "contents");
      crate.key = row.key;
      crate.name = name;
      crate.painted.print(name);
      crate.actual.print(String(contents ?? ""), name);
      crate.printed.print(label || "No label");
      crate.blankets.visible = contents === "blankets";
      crate.boots.visible = contents === "boots";
      crate.kit.visible = contents === "tools";
      if (previous && reset && next.changes.some(change => change.key === crate.key)) changed = true;
    }
    if (changed || result(moment)?.digest !== output?.digest) stamp();
    moment = next;
  }
  update(first);
  return {
    update,
    actions: { "Open North": () => toggle(crates[0], true), "Open South": () => toggle(crates[1], true), "Print labels": stamp },
    frame(time, delta) {
      clock = time;
      if (time < started) started = -8;
      const elapsed = time - started;
      const firstStop = crates[0].loaded ? -1.96 : 0, secondStop = crates[1].loaded ? 1.96 : 0;
      const target = firstStop * rise(elapsed, 0, .65) + (secondStop - firstStop) * rise(elapsed, 1.28, 2.14) - secondStop * rise(elapsed, 2.74, 3.33);
      carrier.position.x = target + location * (1 - rise(elapsed, 0, .65));
      const press = (start: number) => rise(elapsed, start, start + .265) - rise(elapsed, start + .297, start + .54);
      piston.position.y = .43 * ((crates[0].loaded ? press(.67) : 0) + (crates[1].loaded ? press(2.16) : 0));
      for (const [index, crate] of crates.entries()) {
        crate.shift = THREE.MathUtils.damp(crate.shift, crate.loaded ? 0 : 7, 4.5, delta);
        crate.crate.position.x = (index ? 1 : -1) * (1.96 + crate.shift);
        crate.crate.visible = crate.shift < 5.6;
        const steps = max(1, Math.ceil(delta * 120));
        const step = min(delta, .12) / steps;
        for (let i = 0; i < steps; i++) {
          crate.speed += ((Number(crate.open) * 1.782 - crate.angle) * 76 - crate.speed * 13) * step;
          crate.angle = THREE.MathUtils.clamp(crate.angle + crate.speed * step, 0, 1.867);
        }
        crate.lid.rotation.x = -crate.angle;
      }
    },
  };
}

export function laboratory(stage: Stage, first: Moment): Exhibit {
  const tools = workshop(stage);
  const scenes = [first.example ? shippingDesk : printingPress, sorter, balance, tensionFrames, turntables, separationTable];
  const exhibit = scenes[first.number](stage, tools, first);
  return { ...exhibit, frame(time, delta) {
    tools.motes.position.x = .12 * sin(.4 * time);
    tools.motes.position.y = .18 * cos(.56 * time);
    exhibit.frame(time, delta);
  } };
}

type Specimen = { tag: string; mark: string; source: string; key: string };
const samples = (moment: Moment) => moment.records.filter(row => row.values && row.source === (moment.example ? "BeadRow" : "AtomRow"))
  .map(({ key, source, values }) => ({ tag: String(values!.tag), key, source, mark: String(values!.symbol ?? values!.color) }));
const selectedTag = (moment: Moment) => {
  const graph = moment.graphs.find(g => g.id === moment.graph);
  return tag(graph?.entities.find(item => item.id === moment.selected));
};
const mark = (item: Entity) => value(item, "symbol") || value(item, "color");
const pigments: Record<string, number> = {
  O: 0xc53228, O18: 0x982653, H: 0xf9e9c2, N: 0x365aca, C: 0x313432, Xe: 0x7856a2,
  blue: 0x1763ac, blue2: 0x104c7a, gold: 0xf1ad32,
};

function specimen(stage: Stage, tools: Workshop, parent: THREE.Object3D, radius: number) {
  const group = tools.group(parent);
  const glaze = tools.finish(0xffffff, .25, .08);
  tools.ball(group, glaze, 0, 0, 0, radius);
  const lettering = texture(384, 280, () => {});
  const paint = new THREE.MeshBasicMaterial({ map: lettering, transparent: true, depthWrite: false, toneMapped: false });
  const face = tools.mesh(group, new THREE.SphereGeometry(radius * 1.009, 28, 20, PI / 2 - 1.02, 2.04, PI / 2 - .745, 1.49), paint, 0, 0, 0);
  const context = (lettering.image as HTMLCanvasElement).getContext("2d")!;
  let current = "";
  const set = (name: string, symbol: string) => {
    group.visible = !!name;
    const key = name + "\n" + symbol;
    if (!group.visible || key === current) return;
    current = key;
    glaze.color.set(pigments[symbol] ?? 0x5b746a);
    context.clearRect(0, 0, 384, 280);
    context.fillStyle = symbol === "H" || symbol === "gold" ? "#201d1b" : "#fff3cb";
    context.textAlign = "center";
    context.font = "700 " + (symbol.length > 2 ? 111 : 156) + "px " + (/\d/.test(symbol) ? "system-ui" : "Georgia, serif");
    context.fillText(symbol || "?", 192, 166, 332);
    context.font = "600 78px system-ui";
    context.fillText(name.slice(0, 12), 192, 251, 260);
    lettering.needsUpdate = true;
  };
  return { group, set, faceCamera: () => { if (group.visible) face.lookAt(stage.camera.position); } };
}

type Instrument = {
  load: (moment: Moment, sample: Specimen) => void;
  frame: Exhibit["frame"];
  actions: Record<string, () => void>;
};

function sampleTray(stage: Stage, tools: Workshop, first: Moment, instrument: Instrument): Exhibit {
  const { group, box, cylinder, ring, contact, brass, iron, enamel, walnut } = tools;
  const tray = group(stage.root, 0, 0, 1.94);
  const count = first.example ? 3 : first.number === 4 ? 8 : 6;
  const width = first.number === 4 ? .92 : 1.14;
  const span = count * width + .26;
  contact(tray, 0, 0, 0, span * 1.4, 1.8);
  box(tray, walnut, 0, .113, 0, span, .226, .99, .054);
  box(tray, brass, 0, .181, 0, span + .015, .038, 1);
  box(tray, enamel, 0, .219, 0, span - .07, .066, .96, .032);
  let moment = first, active = first.example && first.number === 2 ? "b2" : "", hasInput = false;
  const choose = (sample: Specimen) => {
    active = sample.tag;
    instrument.load(moment, sample);
    stage.record(sample.source, sample.key);
    const output = result(moment)?.entities.find(e => tag(e) === active);
    const input = moment.graphs.find(g => g.id === (moment.example ? "tray" : "bench"));
    const original = input?.entities.find(e => tag(e) === active);
    if (output) stage.choose(output.id, outputName(moment));
    else if (original) stage.choose(original.id, input!.id);
  };
  const places = Array.from({ length: count }, (_, i) => {
    const x = (i - (count - 1) / 2) * width;
    const seat = group(tray, x, .265, 0);
    cylinder(seat, iron, 0, 0, 0, .363, .042);
    ring(seat, brass, 0, .037, 0, .326, .027);
    const cursor = ring(seat, brass, 0, .127, 0, .418, .036);
    const ball = specimen(stage, tools, seat, .362);
    ball.group.position.y = .33;
    let sample: Specimen | undefined;
    stage.pick(seat, () => { if (sample) choose(sample); });
    return {
      update(item?: Specimen) {
        sample = item;
        ball.set(item?.tag ?? "", item?.mark ?? "");
      },
      frame(delta: number) {
        cursor.visible = sample?.tag === active;
        ball.group.position.y = THREE.MathUtils.damp(ball.group.position.y, cursor.visible ? .47 : .33, 12, delta);
        ball.faceCamera();
      },
    };
  });
  const update = (next: Moment) => {
    const items = samples(next);
    const change = next.changes.find(r => r.source === items[0]?.source && r.values);
    const tagFromSelection = next.selected !== moment.selected ? selectedTag(next) : "";
    const choice = tagFromSelection || (moment.index !== next.index ? String(change?.values?.tag ?? "") : "");
    const sample = items.find(s => s.tag === choice) ?? items.find(s => s.tag === active) ?? items[0];
    const reload = !hasInput || moment.index !== next.index || moment.graphs.some(g => next.graphs.find(h => h.id === g.id)?.digest !== g.digest)
      || next.graphs.length !== moment.graphs.length || sample?.tag !== active;
    moment = next;
    hasInput = !!sample;
    active = sample?.tag ?? "";
    for (const [i, place] of places.entries()) place.update(items.find(s => s.tag === (first.example ? "b" : "a") + (i + 1)));
    if (reload && sample) instrument.load(next, sample);
  };
  update(first);
  const next = () => {
    const items = samples(moment);
    if (items.length) choose(items[(items.findIndex(s => s.tag === active) + 1) % items.length]);
  };
  return {
    update,
    actions: { [first.example ? "Next bead" : "Next atom"]: next, ...instrument.actions },
    frame(time, delta) {
      for (const place of places) place.frame(delta);
      instrument.frame(time, delta);
    },
  };
}

function printingPress(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, ball, cylinder, box, plate, ring, contact, enamel, brass, bronze, copper, iron, cream, steel, walnut } = tools;
  stage.view([.44, 5.57, 10.68], [0, 1.47, .11], 30);
  const machine = group(stage.root, 0, 0, -.36);
  contact(machine, 0, 0, 0, 10.2, 4.6);
  box(machine, walnut, 0, .17, 0, 8.48, .34, 2.62, .12);
  box(machine, brass, 0, .34, 0, 8.33, .068, 2.51, .026);
  box(machine, enamel, 0, .542, 0, 8.18, .356, 2.39, .091);
  for (const side of [-1, 1]) {
    const x = side * 1.12;
    cylinder(machine, bronze, x, .846, -.21, .225, .32);
    cylinder(machine, steel, x, 1.978, -.21, .113, 2.35);
    for (const y of [1.007, 2.865, 3.286]) cylinder(machine, brass, x, y, -.21, .175, .121);
  }
  box(machine, enamel, 0, 3.078, -.21, 2.75, .384, .72, .103);
  box(machine, bronze, 0, 3.282, -.21, 2.59, .055, .62, .024);
  const handle = group(machine, 0, 3.092, .212);
  ring(handle, copper, 0, 0, 0, .588, .082).rotation.x = 0;
  for (let i = 0; i < 3; i++) box(handle, brass, 0, 0, 0, .068, 1.144, .076, .033).rotation.z = PI * i / 3;
  cylinder(handle, brass, 0, 0, .093, .142, .29).rotation.x = PI / 2;
  ball(handle, iron, .492, .308, .141, .11);
  const head = group(machine, 0, 1.995, -.21);
  cylinder(head, brass, 0, .851, 0, .18, 1.81);
  for (let thread = 0; thread < 20; thread++) ring(head, bronze, 0, .261 + thread * .067, 0, .177, .017);
  box(head, enamel, 0, .085, 0, 1.762, .258, .934, .065);
  box(head, copper, 0, -.117, 0, 1.659, .152, .875, .041);
  for (let i = -5; i <= 5; i++) cylinder(machine, steel, i * .19, .781, -.21, .09, 1.22).rotation.x = PI / 2;
  const sheet = group(machine);
  box(sheet, cream, 0, .889, -.21, 1.63, .052, .955, .024);
  const stamp = plate(sheet, [0, .923, -.21], 1.403, .812, false, PI / 2);
  const input = specimen(stage, tools, machine, .771);
  input.group.position.set(-2.72, 1.627, 0);
  cylinder(machine, bronze, -2.72, .784, 0, .736, .156);
  ring(machine, brass, -2.72, .89, 0, .628, .074);
  const register = group(machine, 2.744, 1.783, -.23);
  register.rotation.x = -.37;
  box(register, walnut, 0, 0, -.096, 2.02, 2.063, .201, .092);
  const card = plate(register, [0, -.093, .043], 1.785, 1.492);
  card.mount.rotation.x = 0;
  box(register, brass, 0, .81, .102, .774, .265, .149, .041);
  for (const x of [-.243, .243]) ball(register, iron, x, .808, .169, .048);
  const labels = ["Source", "Bench", "Register"].map((name, i) => {
    const sign = plate(machine, [(i - 1) * 2.72, .962, .925], 2.278, .443, true);
    sign.print(name);
    return sign;
  });
  let clock = 0, start = 0, moment = first, current = "";
  const print = () => { start = clock; };
  stage.pick(handle, print);
  stage.pick(head, print);
  const inspect = (name: string) => {
    const item = moment.graphs.find(g => g.id === name)?.entities.find(e => tag(e) === current);
    if (item) stage.choose(item.id, name);
    print();
  };
  stage.pick(register, () => inspect("register"));
  stage.pick(labels[1].mount, () => inspect("bench"));
  stage.pick(input.group, () => stage.record("AtomRow", current));
  return sampleTray(stage, tools, first, {
    load(next, sample) {
      current = sample.tag;
      moment = next;
      const bench = next.graphs.find(g => g.id === "bench")?.entities.find(e => tag(e) === current);
      const entry = result(next)?.entities.find(e => tag(e) === current);
      input.set(current, sample.mark);
      stamp.print(value(bench, "symbol") || "–", current);
      card.print(value(entry, "symbol") || "–", entry ? current + " · " + value(entry, "rank") : "No entry");
      labels[1].print(bench ? "Bench · " + value(bench, "symbol") : "Bench");
      print();
    },
    actions: { "Print card": print },
    frame(time) {
      clock = time;
      const elapsed = time - start;
      const cycle = rise(elapsed, .28, 1.25);
      handle.rotation.z = -turn * cycle;
      head.position.y = 1.995 - .445 * (1 - cos(cycle * turn));
      sheet.position.x = -1.35 * (1 - rise(elapsed, 0, .34));
      stamp.mount.visible = cycle > .46;
      register.rotation.x = -.37 + .097 * sin(19 * elapsed) * exp(-elapsed * 3.5);
      input.faceCamera();
    },
  });
}

function sorter(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, mesh, cylinder, box, plate, ring, rod, contact, enamel, brass, bronze, copper, iron, steel, walnut } = tools;
  stage.view([.18, 4.92, 10.78], [0, 1.67, .12], 30.3);
  const machine = group(stage.root, 0, 0, -.51);
  contact(machine, 0, 0, 0, 10, 4);
  box(machine, walnut, 0, .154, 0, 8.55, .308, 2.36, .13);
  box(machine, brass, 0, .312, 0, 8.44, .058, 2.22, .028);
  box(machine, enamel, 0, .386, 0, 8.43, .126, 2.2, .054);
  for (const sign of [-1, 1]) {
    cylinder(machine, brass, .91 * sign, 1.856, -.79, .086, 2.9);
    cylinder(machine, bronze, .91 * sign, .606, -.79, .165, .339);
    rod(machine, enamel, [.91 * sign, 1.835, -.79], [2.126 * sign, .52, -.79], .084);
    box(machine, bronze, .914 * sign, 3.26, -.347, .235, .217, 1.04, .048);
    for (const z of [-.208, .208]) rod(machine, steel, [.395 * sign, 2.24, z], [2.31 * sign, 1.66, z], .052);
    for (const [x, y] of [[.95, 2.072], [2.145, 1.711]]) {
      cylinder(machine, copper, x * sign, y - .055, 0, .102, .588).rotation.x = PI / 2;
      cylinder(machine, brass, x * sign, y - .055, .311, .056, .048).rotation.x = PI / 2;
    }
  }
  const hopper = mesh(machine, new THREE.CylinderGeometry(1.008, .53, .638, 48, 1, true), copper, 0, 3.15, 0);
  hopper.material.side = THREE.DoubleSide;
  ring(machine, brass, 0, 3.469, 0, 1.014, .058);
  ring(machine, bronze, 0, 2.842, 0, .534, .042);
  const gate = group(machine, 0, 2.206, .012);
  box(gate, enamel, 0, 0, 0, 1.154, .113, .641, .034);
  cylinder(gate, brass, 0, 0, 0, .15, .865).rotation.x = PI / 2;
  box(gate, copper, 0, .011, .462, .874, .102, .108, .024);
  cylinder(gate, bronze, 0, .011, .533, .074, .083).rotation.x = PI / 2;
  const outcome = plate(machine, [0, 1.161, .521], 1.83, .944, true);
  const bins = [-1, 1].map((side, index) => {
    const bowl = group(machine, side * 2.867, .455, 0);
    const shell = new THREE.LatheGeometry([[0, 0], [.8, 0], [.89, .079], [1.13, .54], [1.13, .615],
      [1.034, .61], [.828, .181], [0, .189]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
    const body = mesh(bowl, shell, index ? enamel : bronze, 0, 0, 0);
    ring(bowl, brass, 0, .588, 0, 1.126, .042);
    ring(bowl, copper, 0, .059, 0, .837, .049);
    const label = plate(bowl, [0, .243, 1.135], 2.02, .503, true);
    cylinder(bowl, iron, 0, .302, 0, .943, .256);
    const items = Array.from({ length: 6 }, () => specimen(stage, tools, bowl, .259));
    return { bowl, label, items, body };
  });
  const ball = specimen(stage, tools, machine, .474);
  let clock = 0, start = 0, side = 1, current: Specimen, moment = first;
  const release = () => { start = clock; };
  stage.pick(hopper, release);
  stage.pick(gate, release);
  stage.pick(ball.group, () => { stage.record(current.source, current.key); release(); });
  for (const [i, bin] of bins.entries()) {
    stage.pick(bin.body, release);
    for (const [index, item] of bin.items.entries()) stage.pick(item.group, () => {
      const source = samples(moment).filter(candidate => candidate.tag !== current.tag &&
        !!result(moment)?.entities.some(e => tag(e) === candidate.tag) === !!i)[index];
      if (!source) return;
      stage.record(source.source, source.key);
      const output = result(moment)?.entities.find(e => tag(e) === source.tag);
      if (output) stage.choose(output.id, outputName(moment));
    });
  }
  return sampleTray(stage, tools, first, {
    load(next, sample) {
      moment = next;
      current = sample;
      const output = result(next);
      const included = new Set(output?.entities.map(tag));
      side = included.has(sample.tag) ? 1 : -1;
      for (const [i, bin] of bins.entries()) {
        const contents = samples(next).filter(s => included.has(s.tag) === !!i);
        bin.label.print((i ? "Kept" : "Left out") + " · " + contents.length);
        const rest = contents.filter(s => s.tag !== sample.tag);
        for (const [j, bead] of bin.items.entries()) {
          const item = rest[j], angle = turn * j / max(2, rest.length);
          bead.set(item?.tag ?? "", item?.mark ?? "");
          bead.group.position.set(.71 * cos(angle), .691, .692 * sin(angle));
        }
      }
      ball.set(sample.tag, sample.mark);
      outcome.print(sample.mark, sample.tag);
      release();
    },
    actions: { "Drop again": release },
    frame(time, delta) {
      clock = time;
      const elapsed = time - start;
      gate.rotation.z = THREE.MathUtils.damp(gate.rotation.z, -side * .256 * rise(elapsed, .08, .42), 15, delta);
      const travel = min(1, max(0, (elapsed - .46) / .846));
      const distance = 2.31 * (.27 * travel + .73 * travel ** 2);
      const falling = max(0, elapsed - 1.306);
      const bounce = max(0, falling - .341);
      const height = 3.926 - 1.246 * min(1, elapsed / .46) ** 2 - distance * .295;
      ball.group.position.set(side * (distance + .557 * rise(falling, -.12, .32)),
        height - .882 * min(1, falling / .341) ** 2 + .23 * Math.abs(sin(17 * bounce)) * exp(-6.7 * bounce), 0);
      ball.faceCamera();
      for (const bin of bins) for (const item of bin.items) item.faceCamera();
    },
  });
}

function balance(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, mesh, ball, cylinder, box, plate, ring, rod, contact, enamel, brass, bronze, copper, steel, walnut, iron } = tools;
  stage.view([.32, 5.394, 11.33], [0, 1.697, .1], 29.9);
  const body = group(stage.root, 0, 0, -.51);
  contact(body, 0, 0, 0, 10, 4.47);
  box(body, walnut, 0, .14, 0, 8.24, .28, 2.59, .09);
  box(body, brass, 0, .281, 0, 8.1, .072, 2.45, .034);
  box(body, enamel, 0, .366, 0, 8.057, .147, 2.404, .073);
  for (const [y, radius, height, material] of [[.499, .875, .151, bronze], [.661, .62, .178, brass], [2.125, .201, 2.797, enamel],
    [.923, .342, .322, copper], [1.186, .271, .169, brass], [3.706, .28, .437, bronze]] as const)
    cylinder(body, material, 0, y, -.44, radius, height);
  ball(body, brass, 0, 4.036, -.44, .206);
  for (const x of [-3.58, 3.58]) {
    ball(body, brass, x, .477, 0, .095);
    cylinder(body, bronze, x, .461, 0, .157, .101);
  }
  const beam = group(body, 0, 3.6, 0);
  cylinder(beam, copper, 0, 0, -.045, .253, .464).rotation.x = PI / 2;
  cylinder(beam, brass, 0, 0, .217, .163, .119).rotation.x = PI / 2;
  cylinder(beam, steel, 0, 0, .29, .069, .067).rotation.x = PI / 2;
  for (const sign of [-1, 1]) {
    rod(beam, brass, [0, .177, 0], [sign * 2.644, 0, 0], .083);
    rod(beam, bronze, [0, -.177, 0], [sign * 2.644, 0, 0], .071);
    for (const x of [1.11, 1.846]) rod(beam, copper, [sign * x, -.132, 0], [sign * x, .133, 0], .048);
    cylinder(beam, brass, sign * 2.644, 0, 0, .116, .302).rotation.x = PI / 2;
  }
  const gauge = group(body, 0, 2.254, .233);
  const dial = texture(512, 512, context => {
    context.fillStyle = "#fff0c8";
    context.fillRect(0, 0, 512, 512);
    context.translate(256, 256);
    for (let i = -10; i <= 10; i++) {
      context.save();
      context.rotate(i * .11);
      context.fillStyle = i ? "#4f4232" : "#b23c24";
      context.fillRect(-3, -243, i ? 5 : 11, i % 5 ? 23 : 51);
      context.restore();
    }
    context.textAlign = "center";
    context.font = "bold 66px Georgia, serif";
    context.fillStyle = "#193f37";
    context.fillText("0", 0, -111);
  });
  cylinder(gauge, copper, 0, 0, 0, .711, .185).rotation.x = PI / 2;
  ring(gauge, brass, 0, 0, .109, .66, .055).rotation.x = 0;
  mesh(gauge, new THREE.CircleGeometry(.638, 64), new THREE.MeshStandardMaterial({ map: dial }), 0, 0, .102);
  const needle = group(gauge, 0, 0, .144);
  box(needle, iron, 0, .235, 0, .034, .726, .025, .012);
  ball(needle, brass, 0, 0, .023, .083);
  const sampleMass = plate(body, [-2.45, .783, 1.337], 2.262, .547, true);
  const weightsMass = plate(body, [2.45, .783, 1.337], 2.262, .547, true);
  const comparison = plate(body, [0, 1.119, .468], 1.963, .548);
  const pans = [-1, 1].map(sign => {
    const assembly = group(body, sign * 2.644, 3.6, 0);
    ring(assembly, copper, 0, -.136, 0, .144, .031).rotation.x = 0;
    for (const angle of [-PI / 2, PI / 6, PI * 5 / 6])
      rod(assembly, brass, [0, -.219, 0], [cos(angle) * 1.081, -1.862, sin(angle) * 1.081], .018);
    const shape = new THREE.LatheGeometry([[0, 0], [.47, .017], [.78, .081], [1.08, .21], [1.13, .255],
      [1.086, .293], [.747, .158], [.501, .094], [0, .062]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
    mesh(assembly, shape, bronze, 0, -2.124, 0);
    ring(assembly, brass, 0, -1.848, 0, 1.11, .041);
    const shade = contact(body, 0, .445, 0, 2.8, 2.081);
    return { assembly, shade, sign };
  });
  const sampleBall = specimen(stage, tools, pans[0].assembly, .586);
  sampleBall.group.position.y = -1.475;
  const weights = Array.from({ length: 20 }, (_, i) => {
    const stack = i % 3, layer = Math.floor(i / 3), angle = -PI / 2 + stack * turn / 3;
    const material = stack === 1 ? copper : brass;
    const weight = group(pans[1].assembly, .383 * cos(angle), -1.983 + layer * .132, .383 * sin(angle));
    cylinder(weight, material, 0, 0, 0, .298, .114);
    ring(weight, bronze, 0, .043, 0, .292, .01);
    return weight;
  });
  let mass: number | undefined, extra = first.example ? 3 : 8, angle = 0, velocity = 0, swing = 0, swingSpeed = 0;
  let moment = first, current: Specimen;
  const changeMass = (amount: number) => {
    extra = min(20, max(0, amount));
    weights.forEach((piece, i) => { piece.visible = i < extra; });
    const unit = first.example ? " g" : "";
    weightsMass.print(extra + unit);
    sampleMass.print(mass === undefined ? "No mass" : mass + unit);
    comparison.print(mass === undefined ? "Waiting" : mass === extra ? "Equal" : mass > extra ? "Left heavier" : "Right heavier");
    swingSpeed = -.53;
  };
  stage.pick(pans[1].assembly, () => changeMass(extra === 20 ? 0 : extra + 1));
  stage.pick(pans[0].assembly, () => {
    stage.record(current.source, current.key);
    const output = result(moment)?.entities.find(e => tag(e) === current.tag);
    if (output) stage.choose(output.id, outputName(moment));
    swingSpeed = .97;
  });
  return sampleTray(stage, tools, first, {
    load(next, sample) {
      current = sample;
      moment = next;
      sampleBall.set(current.tag, current.mark);
      const item = result(moment)?.entities.find(e => tag(e) === sample.tag);
      const resultMass = value(item, "mass");
      mass = resultMass && Number.isFinite(Number(resultMass)) ? Number(resultMass) : undefined;
      changeMass(extra);
    },
    actions: { "Add 1": () => changeMass(extra + 1), "Add 5": () => changeMass(extra + 5), "Clear weights": () => changeMass(0) },
    frame(_time, delta) {
      const target = mass === undefined ? 0 : THREE.MathUtils.clamp((mass - extra) * .038, -.232, .232);
      const steps = max(1, Math.ceil(delta * 120));
      for (let i = 0; i < steps; i++) {
        const step = delta / steps;
        const acceleration = (target - angle) * 38 - velocity * 5.41;
        velocity += acceleration * step;
        angle += velocity * step;
        swingSpeed += (-swing * 31 - swingSpeed * 4.4 + .38 * acceleration * sin(angle)) * step;
        swing += swingSpeed * step;
      }
      beam.rotation.z = angle;
      needle.rotation.z = angle * 3.98;
      for (const { assembly, sign, shade } of pans) {
        assembly.position.set(sign * cos(angle) * 2.644, 3.6 + sign * sin(angle) * 2.644, 0);
        assembly.rotation.z = sign * swing;
        shade.position.x = assembly.position.x + 2 * sin(assembly.rotation.z);
      }
      sampleBall.faceCamera();
    },
  });
}

function bonds(moment: Moment) {
  return moment.records.filter(r => r.source === (moment.example ? "ThreadRow" : "BondRow") && r.values)
    .map(r => ({ left: String(r.values!.left), right: String(r.values!.right), source: r.source, key: r.key }));
}

function coupling(parent: THREE.Object3D, tools: Workshop, thread: boolean, directed: boolean) {
  const { group, cylinder, mesh, brass, copper, steel, cream, leather } = tools;
  const link = group(parent);
  const direction = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  cylinder(link, thread ? leather : steel, 0, 0, 0, thread ? .045 : .068, 1);
  if (thread) {
    const points = Array.from({ length: 121 }, (_, i) => new THREE.Vector3(.039 * sin(i * .52), i / 120 - .5, .039 * cos(i * .52)));
    mesh(link, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, .013, 5, false), cream, 0, 0, 0);
  } else {
    for (const end of [-1, 1]) cylinder(link, copper, 0, .237 * end, 0, .109, .12);
  }
  if (directed) mesh(link, new THREE.ConeGeometry(.174, .158, 24), brass, 0, .036, 0);
  const connect = (start?: THREE.Vector3, end?: THREE.Vector3) => {
    link.visible = !!(start && end);
    if (!start || !end) return;
    link.position.copy(start).lerp(end, .5);
    direction.subVectors(end, start);
    link.scale.y = direction.length();
    link.quaternion.setFromUnitVectors(up, direction.normalize());
  };
  return { link, connect };
}

function tensionFrames(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, box, rod, ring, ball, cylinder, contact, plate, brass, iron, enamel, bronze, walnut, copper } = tools;
  stage.view([.27, 5.404, 10.56], [0, 1.94, 0], 30.3);
  const base = group(stage.root);
  contact(base, 0, 0, 0, 11, 4.91);
  box(base, walnut, 0, .171, 0, 8.84, .342, 2.724, .103);
  box(base, brass, 0, .34, 0, 8.75, .057, 2.615, .021);
  box(base, enamel, 0, .46, 0, 8.632, .21, 2.58, .052);
  let moment = first, active = "", turnIndex = 0;
  const positions: Point[] = first.example ? [[0, .733, .44], [1.002, -.663, .44], [-1.002, -.663, .44]]
    : [[-1.023, .716, .44], [1.023, .716, .44], [1.023, -.716, .44], [-1.023, -.716, .44]];
  const panels = [-1, 1].map(side => {
    const original = side < 0;
    const center = side * 2.141;
    const rack = group(base, center, 2.212, -.08);
    rack.rotation.x = -.368;
    const label = plate(base, [center, .58, 1.342], 3.493, .648, true);
    box(rack, walnut, 0, 0, -.152, 4.115, 3.571, .253, .111);
    box(rack, brass, 0, 0, -.037, 3.983, 3.448, .102, .051);
    box(rack, original ? iron : enamel, 0, 0, .029, 3.893, 3.358, .094, .045);
    for (const x of [-1.842, 1.842]) {
      for (const y of [-1.567, 1.567]) ball(rack, brass, x, y, .089, .062);
      rod(rack, bronze, [x, -1.389, .092], [x, 1.389, .092], .029);
    }
    for (const y of [-1.552, 1.552]) rod(rack, bronze, [-1.689, y, .092], [1.689, y, .092], .029);
    const pins = positions.map((position, i) => {
      const [x, y] = position;
      const socket = cylinder(rack, bronze, x, y, .133, .544, .105);
      socket.rotation.x = PI / 2;
      ring(rack, brass, x, y, .204, .501, .031).rotation.x = 0;
      cylinder(rack, iron, x, y, .228, .441, .084).rotation.x = PI / 2;
      const marker = ring(rack, copper, x, y, .234, .603, .054);
      marker.rotation.x = 0;
      const bead = specimen(stage, tools, rack, .486);
      const origin = new THREE.Vector3(...position);
      bead.group.position.copy(origin);
      const name = (first.example ? "b" : "a") + (i + 1);
      const pin = { name, marker, bead, origin, velocity: new THREE.Vector3(), force: new THREE.Vector3(), id: "" };
      stage.pick(bead.group, () => {
        pull(name);
        if (original) stage.record(first.example ? "BeadRow" : "AtomRow", name);
        if (pin.id) stage.choose(pin.id, original ? first.example ? "tray" : "bench" : outputName(moment));
      });
      return pin;
    });
    const connections = Array.from({ length: 6 }, () => {
      const connector = coupling(rack, tools, first.example, true);
      const binding = { connector, from: pins[0], to: pins[0], id: "", length: 0 };
      stage.pick(connector.link, () => {
        pull(binding.from.name);
        if (original) stage.record(first.example ? "ThreadRow" : "BondRow", binding.id);
        else stage.choose(binding.id, outputName(moment));
      });
      return binding;
    });
    return { original, pins, connections, label };
  });
  function pull(name: string) {
    active = name;
    for (const { pins } of panels) {
      const pin = pins.find(item => item.name === active);
      if (pin?.bead.group.visible) pin.velocity.set(-pin.origin.x * 2.39, -pin.origin.y * 3.25, 5.71);
    }
  }
  function update(next: Moment) {
    const items = samples(next);
    const output = result(next);
    const chosen = selectedTag(next);
    const input = next.graphs.find(g => g.id === (next.example ? "tray" : "bench"));
    const changed = next.index !== moment.index || result(moment)?.digest !== output?.digest;
    const pairs = output?.relationships.map(edge => ({
      left: tag(output.entities.find(e => e.id === edge.source)),
      right: tag(output.entities.find(e => e.id === edge.target)), key: edge.id,
    })) ?? [];
    for (const { original, pins, label, connections } of panels) {
      const links = original ? bonds(next) : pairs;
      label.print((original ? "Source" : "Draft") + " · " + links.length + (next.example
        ? links.length === 1 ? " thread" : " threads" : links.length === 1 ? " bond" : " bonds"));
      for (const pin of pins) {
        const sample = items.find(s => s.tag === pin.name);
        const item = (original ? input : output)?.entities.find(e => tag(e) === pin.name);
        const symbol = original ? sample?.mark : item && mark(item);
        pin.id = item?.id ?? "";
        pin.bead.set(symbol === undefined ? "" : pin.name, symbol ?? "");
      }
      for (const [i, binding] of connections.entries()) {
        const from = pins.find(p => p.name === links[i]?.left), to = pins.find(p => p.name === links[i]?.right);
        binding.length = 0;
        if (!from || !to || !from.bead.group.visible || !to.bead.group.visible) continue;
        binding.from = from;
        binding.to = to;
        binding.length = from.origin.distanceTo(to.origin);
        binding.id = links[i].key;
      }
    }
    if (chosen && moment.selected !== next.selected) pull(chosen);
    else if (changed || !active) pull(next.changes.find(c => c.values?.tag)?.key ?? items[0]?.tag);
    moment = next;
  }
  update(first);
  const separation = new THREE.Vector3();
  return {
    update,
    actions: {
      [first.example ? "Pull a bead" : "Pull an atom"]: () => {
        const items = samples(moment);
        const selected = items[turnIndex++ % items.length];
        if (selected) { pull(selected.tag); stage.record(selected.source, selected.key); }
      },
    },
    frame(_time, delta) {
      const steps = max(1, Math.ceil(delta * 120));
      const step = delta / steps;
      for (const { pins, connections } of panels) {
        for (let i = 0; i < steps; i++) {
          for (const pin of pins) pin.force.subVectors(pin.origin, pin.bead.group.position).multiplyScalar(29).addScaledVector(pin.velocity, -4.1);
          for (const { from, to, length } of connections) {
            if (!length) continue;
            separation.subVectors(to.bead.group.position, from.bead.group.position);
            const distance = separation.length();
            separation.multiplyScalar(51 * (distance - length) / max(.01, distance));
            from.force.add(separation);
            to.force.sub(separation);
          }
          for (const pin of pins) {
            pin.velocity.addScaledVector(pin.force, step);
            const position = pin.bead.group.position.addScaledVector(pin.velocity, step);
            if (position.z < pin.origin.z) {
              position.z = pin.origin.z;
              pin.velocity.z = Math.abs(pin.velocity.z) * .37;
            }
          }
        }
        for (const pin of pins) {
          pin.marker.visible = pin.name === active && pin.bead.group.visible;
          pin.bead.faceCamera();
        }
        for (const { connector, from, to, length } of connections)
          connector.connect(length ? from.bead.group.position : undefined, to.bead.group.position);
      }
    },
  };
}

function turntables(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, mesh, cylinder, plate, ring, ball, rod, contact, brass, iron, bronze, copper, walnut, enamel, glass } = tools;
  stage.view([.25, 5.41, 10.9], [0, 1.73, .11], 30);
  let moment = first, current = "", groupName = "", clock = 0, started = -3;
  const rotate = () => { started = clock; };
  const stations = [-1, 1].map(side => {
    const base = group(stage.root, side * 2.055, 0, -.53), original = side < 0;
    contact(base, 0, 0, 0, 5, 4.8);
    cylinder(base, walnut, 0, .259, 0, 1.884, .486);
    cylinder(base, bronze, 0, .466, 0, 1.82, .146);
    cylinder(base, enamel, 0, .596, 0, 1.766, .192);
    ring(base, brass, 0, .71, 0, 1.677, .047);
    ring(base, brass, 0, .171, 0, 1.882, .037);
    const label = plate(base, [0, 1.064, 1.764], 2.796, .606, true);
    const lid = [[1.646, .69], [1.622, .743], [1.622, 2.54], [1.595, 2.769], [1.53, 2.983], [1.381, 3.221],
      [1.19, 3.412], [.996, 3.523], [.74, 3.629], [.503, 3.68], [.336, 3.704], [.194, 3.705]];
    mesh(base, new THREE.LatheGeometry(lid.map(([r, y]) => new THREE.Vector2(r, y)), 64), glass, 0, 0, 0);
    const cap = cylinder(base, bronze, 0, 3.708, 0, .372, .121);
    cylinder(base, brass, 0, 3.851, 0, .192, .189);
    ball(base, copper, 0, 3.989, 0, .237).scale.y = .144;
    const platter = group(base);
    cylinder(platter, iron, 0, .738, 0, 1.47, .086);
    for (const radius of [.31, .915, 1.31]) ring(platter, brass, 0, .79, 0, radius, .013);
    for (let line = 0; line < 24; line++) {
      const angle = turn * line / 24;
      rod(platter, brass, [1.29 * cos(angle), .792, 1.29 * sin(angle)], [1.422 * cos(angle), .792, 1.422 * sin(angle)], .012);
    }
    const support = cylinder(platter, brass, 0, 1.258, 0, .066, .942);
    const model = group(platter, 0, 1.995, 0);
    const center = specimen(stage, tools, model, .47);
    const members = Array.from({ length: 4 }, () => {
      const bead = specimen(stage, tools, model, .344);
      const joint = coupling(model, tools, first.example, false);
      const member = { bead, joint, id: "", key: "", record: "" };
      stage.pick(bead.group, () => {
        rotate();
        if (original) stage.record(first.example ? "BeadRow" : "AtomRow", member.key);
        const graph = moment.graphs.find(g => g.id === (original ? first.example ? "tray" : "bench" : outputName(moment)));
        const entity = graph?.entities.find(e => tag(e) === member.key && e.type !== "Water");
        if (entity) stage.choose(entity.id, graph?.id);
      });
      stage.pick(joint.link, () => {
        rotate();
        if (original) stage.record(first.example ? "ThreadRow" : "BondRow", member.record);
        else if (member.id) stage.choose(member.id, outputName(moment));
      });
      return member;
    });
    stage.pick(center.group, () => {
      rotate();
      if (original) stage.record(first.example ? "BeadRow" : "AtomRow", current);
      const graph = original ? moment.graphs.find(g => g.id === (first.example ? "tray" : "bench")) : result(moment);
      const chosen = graph?.entities.find(e => tag(e) === (original ? current : groupName) && (original || first.example || e.type === "Water"));
      if (chosen) stage.choose(chosen.id, graph?.id);
    });
    stage.pick(cap, rotate);
    stage.pick(label.mount, rotate);
    const shadow = contact(platter, 0, .793, 0, 2.414, 2.414);
    return { original, support, center, members, model, label, platter, shadow };
  });
  return sampleTray(stage, tools, first, {
    load(next, sample) {
      current = sample.tag;
      moment = next;
      const input = samples(next);
      const output = result(next);
      const selected = output?.entities.find(e => tag(e) === current && e.type === (first.example ? "Bead" : "Atom"));
      const member = output?.relationships.find(r => r.type === "Contains" && r.target === selected?.id);
      const main = first.example ? selected : output?.entities.find(e => e.type === "Water" && tag(e) === current)
        ?? output?.entities.find(e => e.type === "Water" && e.id === member?.source);
      groupName = tag(main);
      const around = bonds(next).filter(b => b.left === current || b.right === current).map(b => ({
        key: b.left === current ? b.right : b.left, record: b.key, id: "",
      }));
      const parts = output?.relationships.filter(r => r.type === "Contains" && r.source === main?.id)
        .map(r => ({ key: tag(output.entities.find(e => e.id === r.target)), record: "", id: r.id })) ?? [];
      for (const station of stations) {
        const { original, center, members, support, label, shadow } = station;
        const name = original ? current : groupName;
        const neighbors = (original ? around : parts).filter(member => member.key && member.key !== name);
        const included = original || !!main && (first.example || parts.some(p => p.key === name));
        const shown = output?.entities.find(e => e.type !== "Water" && tag(e) === name);
        center.set(included ? name : "", original ? sample.mark : shown ? mark(shown) : "");
        center.group.position.set(0, neighbors.length === 2 ? -.25 : .07, 0);
        support.visible = shadow.visible = included;
        support.position.y = (1.011 + center.group.position.y) / 2 + .788;
        support.scale.y = 1.011 + center.group.position.y;
        const count = neighbors.length;
        if (original) label.print(current + " · " + count + (count === 1 ? " neighbor" : " neighbors"));
        else if (first.example) label.print(main ? "Kept · " + current : "Left out · " + current);
        else label.print(main ? "Water · " + name : "No group · " + current);
        for (const [index, member] of members.entries()) {
          const link = neighbors[index];
          const item = link && input.find(row => row.tag === link.key);
          const reported = link && output?.entities.find(e => tag(e) === link.key && e.type === "Atom");
          member.key = link?.key ?? "";
          member.id = link?.id ?? "";
          member.record = link?.record ?? "";
          member.bead.set(member.key, original ? item?.mark ?? "" : reported ? mark(reported) : "");
          const angle = count === 2 ? (index - .5) * 1.824 : count === 1 ? .961 : turn * index / max(1, count);
          member.bead.group.position.set(1.163 * sin(angle), center.group.position.y + .899 * cos(angle), -.13);
          member.joint.connect(link && included ? center.group.position : undefined, member.bead.group.position);
        }
      }
    },
    actions: { "Turn the models": rotate },
    frame(time) {
      clock = time;
      const angle = .276 * sin(time * .73) + turn * rise(time - started, 0, 2.63);
      for (const station of stations) {
        station.platter.rotation.y = angle;
        station.center.faceCamera();
        for (const member of station.members) member.bead.faceCamera();
      }
    },
  });
}

function separationTable(stage: Stage, tools: Workshop, first: Moment): Exhibit {
  const { group, cylinder, plate, ring, ball, rod, box, contact, brass, iron, bronze, copper, walnut, enamel } = tools;
  stage.view([.448, 5.426, 10.414], [0, 1.711, .23], 30);
  const table = group(stage.root);
  contact(table, 0, 0, 0, 11.96, 5.764);
  box(table, walnut, 0, .211, 0, 8.967, .411, 3.82, .09);
  box(table, brass, 0, .421, 0, 8.832, .062, 3.728, .021);
  box(table, enamel, 0, .478, 0, 8.791, .084, 3.717, .039);
  for (const z of [-1.292, 1.122]) {
    rod(table, brass, [-4.24, .631, z], [4.24, .631, z], .05);
    for (const x of [-4.211, 4.211]) {
      box(table, bronze, x, .604, z, .212, .278, .437, .046);
      ball(table, brass, x, .742, z, .08);
    }
  }
  const slots = Array.from({ length: 4 }, () => {
    const platform = group(table);
    const disk = group(platform, 0, .797, -.197);
    cylinder(disk, iron, 0, -.102, 0, 1, .222);
    cylinder(disk, bronze, 0, .032, 0, .966, .086);
    cylinder(disk, enamel, 0, .071, 0, .903, .08);
    ring(disk, brass, 0, .062, 0, .955, .024);
    for (const radius of [.175, .46, .775]) ring(disk, copper, 0, .112, 0, radius, .008);
    const needle = ring(disk, brass, 0, .126, 0, .836, .031);
    const spine = cylinder(platform, brass, 0, .511, 0, .058, .778);
    const label = plate(platform, [0, .982, 1.684], 2.486, .852);
    const state = { platform, disk, needle, spine, label, id: "", x: 0, velocity: 0, support: new THREE.Vector3() };
    stage.pick(platform, () => {
      spin();
      if (state.id) stage.choose(state.id, outputName(moment));
    });
    return state;
  });
  const pieces = Array.from({ length: first.example ? 3 : 8 }, () => {
    const bead = specimen(stage, tools, table, .526);
    const piece = { bead, name: "", slot: slots[0], offset: new THREE.Vector3(), velocity: new THREE.Vector3(),
      target: new THREE.Vector3(), spring: new THREE.Vector3(), scale: 1, fresh: true };
    stage.pick(bead.group, () => {
      shake(piece.name);
      const input = moment.graphs.find(g => g.id === (first.example ? "tray" : "bench"));
      const entity = input?.entities.find(e => tag(e) === piece.name);
      stage.record(first.example ? "BeadRow" : "AtomRow", piece.name);
      if (entity) stage.choose(entity.id, input?.id);
    });
    return piece;
  });
  const links = Array.from({ length: first.example ? 2 : 6 }, () => {
    const connector = coupling(table, tools, first.example, false);
    const link = { connector, left: pieces[0], right: pieces[0], key: "", distance: 0 };
    stage.pick(connector.link, () => {
      stage.record(first.example ? "ThreadRow" : "BondRow", link.key);
      shake(link.left.name);
    });
    return link;
  });
  let moment = first, active = "", angle = 0, clock = 0, spinning = -3, index = 0, firstLoad = true;
  function spin() { if (clock - spinning >= 2.22) spinning = clock; }
  function shake(name: string) {
    active = name;
    const piece = pieces.find(p => p.name === name);
    if (piece) piece.velocity.set(piece.offset.x > 0 ? -3.46 : 3.46, 3.685, 2.36);
  }
  function update(next: Moment) {
    const items = samples(next), joints = bonds(next), output = result(next);
    const touching = new Map(items.map(row => [row.tag, [] as string[]]));
    for (const { left, right } of joints) {
      touching.get(left)?.push(right);
      touching.get(right)?.push(left);
    }
    const groups: string[][] = [];
    const remaining = new Set(touching.keys());
    for (const tag of remaining) {
      const connected = [tag];
      remaining.delete(tag);
      for (const name of connected) {
        for (const other of touching.get(name) ?? []) if (remaining.delete(other)) connected.push(other);
      }
      groups.push(connected);
    }
    const spacing = min(4.13, 8.216 / max(1, groups.length));
    const width = spacing * .401;
    const selected = selectedTag(next);
    if (selected && next.selected !== moment.selected) shake(selected);
    for (const [i, piece] of pieces.entries()) {
      const item = items[i];
      if (piece.name !== item?.tag) piece.fresh = true;
      piece.name = item?.tag ?? "";
      piece.bead.set(piece.name, item?.mark ?? "");
    }
    for (const [i, slot] of slots.entries()) {
      const names = groups[i];
      const wasVisible = slot.platform.visible;
      slot.platform.visible = !!names;
      if (!names) continue;
      slot.x = spacing * (i - (groups.length - 1) / 2);
      if (firstLoad || !wasVisible) slot.platform.position.x = slot.x;
      slot.disk.scale.set(width, 1, width);
      slot.label.mount.scale.x = min(1, spacing * .369);
      const cards = output?.entities.filter(e => names.includes(tag(e))) ?? [];
      slot.id = cards[0]?.id ?? "";
      slot.label.print(cards.length ? cards.map(card => value(card, "formula") || "?").join(" / ") : "No label",
        cards.map(tag).join(" · "));
      const neighbors = (name: string) => touching.get(name) ?? [];
      const center = names.reduce((chosen, name) => neighbors(name).length > neighbors(chosen).length ? name : chosen);
      const adjacent = neighbors(center);
      const offsets = new Map<string, Point>([[center, [0, 0, 0]]]);
      if (names.length === 2) {
        offsets.set(names[0], [-.482, 0, 0]);
        offsets.set(names[1], [.482, 0, 0]);
      } else if (adjacent.length === 3) {
        adjacent.forEach((name, order) => {
          const angle = (order - 1) * turn / 3;
          offsets.set(name, [.744 * sin(angle), .682 * cos(angle), .12]);
        });
      } else if (adjacent.length === 2) {
        const extra = names.find(name => name !== center && !adjacent.includes(name));
        const left = adjacent.find(name => extra && neighbors(name).includes(extra)) ?? adjacent[0];
        const right = adjacent.find(name => name !== left)!;
        offsets.set(center, [extra ? .35 : 0, -.255, 0]);
        offsets.set(left, [extra ? -.35 : -.63, extra ? -.255 : .27, .061]);
        offsets.set(right, [extra ? .64 : .63, extra ? .432 : .27, -.062]);
        if (extra) offsets.set(extra, [-.64, .432, .01]);
      }
      for (const piece of pieces.filter(p => names.includes(p.name))) {
        piece.slot = slot;
        piece.scale = max(.603, width / 1.65);
        piece.bead.group.scale.setScalar(piece.scale);
        piece.offset.set(...(offsets.get(piece.name) ?? [0, 0, 0])).multiplyScalar(width);
        if (piece.name === center) slot.support = piece.bead.group.position;
      }
    }
    for (const [i, link] of links.entries()) {
      const bond = joints[i];
      const left = bond && pieces.find(p => p.name === bond.left);
      const right = bond && pieces.find(p => p.name === bond.right);
      link.distance = 0;
      if (!left || !right) continue;
      link.key = bond.key;
      link.left = left;
      link.right = right;
      link.distance = left.offset.distanceTo(right.offset);
    }
    firstLoad = false;
    moment = next;
  }
  update(first);
  const displacement = new THREE.Vector3(), foot = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    update,
    actions: {
      "Turn the models": spin,
      [first.example ? "Pull a bead" : "Pull an atom"]: () => {
        const rows = samples(moment), row = rows[index++ % rows.length];
        if (row) { shake(row.tag); stage.record(row.source, row.key); }
      },
    },
    frame(time, delta) {
      clock = time;
      angle = .284 * sin(time * .83) + turn * rise(time - spinning, 0, 2.22);
      const steps = max(1, Math.ceil(delta * 120)), step = delta / steps;
      for (let n = 0; n < steps; n++) {
        for (const slot of slots) if (slot.platform.visible) {
          slot.velocity += (60 * (slot.x - slot.platform.position.x) - 12 * slot.velocity) * step;
          slot.platform.position.x += slot.velocity * step;
          slot.needle.visible = slot.id === moment.selected || pieces.some(piece => piece.name && piece.name === active && piece.slot === slot);
        }
        for (const piece of pieces) if (piece.name) {
          const { target, offset, slot, velocity, spring, bead } = piece;
          target.set(slot.platform.position.x + cos(angle) * offset.x + sin(angle) * offset.z,
            2.156 + offset.y, -.197 + cos(angle) * offset.z - sin(angle) * offset.x);
          if (piece.fresh) {
            bead.group.position.copy(target);
            velocity.set(0, 0, 0);
            piece.fresh = false;
          }
          spring.subVectors(target, bead.group.position).multiplyScalar(81).addScaledVector(velocity, -8.5);
        }
        for (const { left, right, distance } of links) if (distance) {
          displacement.subVectors(right.bead.group.position, left.bead.group.position);
          const length = displacement.length();
          displacement.multiplyScalar((length - distance) * 92 / max(length, .005));
          left.spring.add(displacement);
          right.spring.sub(displacement);
        }
        for (const piece of pieces) if (piece.name) {
          piece.velocity.addScaledVector(piece.spring, step);
          piece.bead.group.position.addScaledVector(piece.velocity, step);
        }
      }
      for (const slot of slots) if (slot.platform.visible) {
        foot.set(slot.platform.position.x, .916, -.197);
        displacement.subVectors(slot.support, foot);
        slot.spine.position.copy(foot).lerp(slot.support, .5).sub(slot.platform.position);
        slot.spine.scale.y = displacement.length();
        slot.spine.quaternion.setFromUnitVectors(up, displacement.normalize());
      }
      for (const piece of pieces) piece.bead.faceCamera();
      for (const { connector, left, right, distance } of links)
        connector.connect(distance ? left.bead.group.position : undefined, right.bead.group.position);
    },
  };
}
