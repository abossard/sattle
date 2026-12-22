import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { valueText, type Entity } from "../../../../src/core/model";
import type { Exhibit, Moment, Point, RecordRow, Stage, Surface } from "./stage";

const { sin, cos, PI, max, min, abs } = Math;
const tau = PI * 2, cream = 0xf4deb3, iron = 0x283438, oak = 0x764027, pine = 0x275346, red = 0xa5392b;
const property = (e: Entity | undefined, name: string) => e?.props[name] ? valueText(e.props[name]) : "";
const tag = (e: Entity) => property(e, "tag");
const objects = (m: Moment, graph: string, type: string) => m.graphs.find(g => g.id === graph)?.entities.filter(e => e.type === type) ?? [];
const position = (p: Point) => new T.Vector3(...p);

function group(parent: T.Object3D, at: Point = [0, 0, 0]) {
  const o = new T.Group();
  o.position.set(...at);
  parent.add(o);
  return o;
}

function bench() {
  const block = new T.BoxGeometry(), round = new RoundedBoxGeometry(1, 1, 1, 2, .06);
  const column = new T.CylinderGeometry(1, 1, 1, 24), slope = new T.CylinderGeometry(.15, 1, 1, 12);
  const globe = new T.SphereGeometry(1, 20, 12), leaf = new T.DodecahedronGeometry(1);
  const colors = new Map<number, T.MeshStandardMaterial>();
  const brass = new T.MeshStandardMaterial({ color: 0xd59e56, roughness: .3, metalness: .77 });
  const steel = new T.MeshStandardMaterial({ color: 0xa2a29b, roughness: .35, metalness: .65 });
  let seed = 913;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function form(parent: T.Object3D, shape: T.BufferGeometry, at: Point, size: Point, paint: Surface) {
    if (typeof paint === "number") {
      if (!colors.has(paint)) colors.set(paint, new T.MeshStandardMaterial({ color: paint, roughness: .84 }));
      paint = colors.get(paint)!;
    }
    const mesh = new T.Mesh(shape, paint);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const box = (g: T.Object3D, at: Point, size: Point, paint: Surface, soft = false) => form(g, soft ? round : block, at, size, paint);
  const ball = (g: T.Object3D, at: Point, size: Point, paint: Surface) => form(g, globe, at, size, paint);
  const cylinder = (g: T.Object3D, at: Point, radius: number, height: number, paint: Surface) =>
    form(g, column, at, [radius, height, radius], paint);
  const cone = (g: T.Object3D, at: Point, radius: number, height: number, paint: Surface) =>
    form(g, slope, at, [radius, height, radius], paint);
  function rod(g: T.Object3D, from: Point, to: Point, r: number, paint: Surface) {
    const a = position(from), b = position(to);
    const mesh = cylinder(g, a.clone().lerp(b, .5).toArray(), r, a.distanceTo(b), paint);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
  }
  function bundle(g: T.Object3D) {
    const groups = new Map<T.BufferGeometry, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>();
    for (const mesh of g.children) {
      if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || !mesh.material.isMeshStandardMaterial || mesh.material.map ||
        mesh.material.transparent || mesh.material.metalness || mesh.material.emissive.getHex()) continue;
      if (!groups.has(mesh.geometry)) groups.set(mesh.geometry, []);
      groups.get(mesh.geometry)!.push(mesh);
    }
    for (const [shape, parts] of groups) {
      if (parts.length < 3) continue;
      const combined = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ roughness: .84 }), parts.length);
      combined.castShadow = combined.receiveShadow = true;
      parts.forEach((p, i) => {
        p.updateMatrix();
        combined.setMatrixAt(i, p.matrix);
        combined.setColorAt(i, p.material.color);
        p.removeFromParent();
      });
      g.add(combined);
    }
  }
  function steam(g: T.Object3D, at: Point, width: number, height: number, hue: number) {
    const image = document.createElement("canvas");
    image.width = image.height = 96;
    const ctx = image.getContext("2d")!, gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(.45, "#ffffffb0");
    gradient.addColorStop(1, "#ffffff00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
    const map = new T.CanvasTexture(image);
    const clouds = Array.from({ length: 14 }, () => {
      const cloud = new T.Sprite(new T.SpriteMaterial({ map, color: hue, depthWrite: false }));
      cloud.raycast = () => {};
      g.add(cloud);
      return cloud;
    });
    return (time: number) => clouds.forEach((cloud, i) => {
      const t = (i / clouds.length + .35 * time) % 1;
      cloud.position.set(at[0] - t * (.32 + t * .8) + .09 * sin(time * 3 + i), at[1] + t * height, at[2] + .06 * cos(i));
      cloud.material.opacity = .34 * (1 - t) * (.73 + .27 * sin(time * 4 + i));
      cloud.scale.setScalar(width * (.47 + 1.8 * t));
    });
  }
  return { box, cylinder, cone, rod, ball, form, leaf, brass, steel, bundle, random, steam };
}

function sign(parent: T.Object3D, at: Point, width: number, height: number, paper: string, ink: string, tilt = 0) {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 640, h = canvas.height = Math.round(w * height / width);
  const ctx = canvas.getContext("2d")!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map, toneMapped: false }));
  mesh.position.set(...at);
  mesh.rotation.x = -tilt;
  parent.add(mesh);
  let prior = "";
  function write(heading: string, title: string, detail: string, color = ink) {
    const stamp = [heading, title, detail, color].join("/");
    if (stamp === prior) return;
    prior = stamp;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const line = (message: string, center: number, size: number, family: string) => {
      const metrics = (px: number) => "bold " + Math.round(px) + "px " + family;
      ctx.font = metrics(size * h);
      ctx.font = metrics(size * h * min(1, (w - 54) / ctx.measureText(message).width));
      ctx.fillText(message, w / 2, center * h);
    };
    ctx.fillStyle = ink;
    if (heading) line(heading, .19, .17, "system-ui");
    ctx.fillStyle = color;
    line(title, detail ? .49 : heading ? .62 : .5, detail ? .34 : heading ? .45 : .58, "Georgia, serif");
    ctx.fillStyle = ink;
    if (detail) line(detail, .8, .18, "system-ui");
    map.needsUpdate = true;
  }
  return { mesh, write };
}

function library(stage: Stage, first: Moment): Exhibit {
  const { box, rod, ball, cylinder, cone, brass, steel, bundle, random } = bench();
  const { root, view, pick, record, choose } = stage;
  const interior = group(root);
  stage.scene.background = new T.Color(0xbaad89);
  const overview = () => view([.35, 8.1, 7.6], [0, .3, 0], 34);
  overview();
  const wood = document.createElement("canvas");
  wood.width = 1024;
  wood.height = 256;
  const ctx = wood.getContext("2d")!;
  ctx.fillStyle = "#91502d";
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 440; ++i) {
    const y = random() * 256;
    ctx.strokeStyle = i % 2 ? "rgba(246,184,104,.16)" : "rgba(30,13,6,.22)";
    ctx.lineWidth = random() * 2.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(370, y + 7 * sin(y * .13), 570, y + 7 * cos(y * .09), 1024, y);
    ctx.stroke();
  }
  const grain = new T.CanvasTexture(wood);
  grain.colorSpace = T.SRGBColorSpace;
  const walnut = new T.MeshStandardMaterial({ map: grain, roughness: .5 });
  box(interior, [0, -.38, 0], [18, .4, 10], oak);
  for (let z = -4; z <= 5; ++z) box(interior, [0, -.1, z], [17, .2, .998], walnut, true);
  box(interior, [0, .02, .18], [8.25, .045, 5.04], 0x59331c, true);
  box(interior, [0, .054, .18], [8.1, .032, 4.9], 0x23564e, true);
  for (const side of [-1, 1]) {
    box(interior, [0, .075, .18 + 2.34 * side], [7.9, .01, .016], 0xc2a26a);
    box(interior, [3.94 * side, .075, .18], [.016, .01, 4.67], 0xc2a26a);
  }
  box(interior, [0, 3.5, -5], [24, 10, .14], 0x3e281f);
  const bindings = [0x832c27, 0x42645d, 0x232c3b, 0x95612e, 0x69442f, 0x596442];
  for (let shelf = 0; shelf < 4; shelf++) {
    const low = 1.57 * shelf;
    box(interior, [0, low, -4.02], [19, .13, 1.6], walnut);
    for (let x = -9; x < 9;) {
      const h = .87 + .49 * random(), w = .14 + .21 * random();
      box(interior, [x, low + .07 + h / 2, -4], [w, h, 1.11], bindings[Math.floor(random() * bindings.length)], true);
      for (const off of [.22, .72, .8]) box(interior, [x, low + h * off, -3.441], [w * .94, .024, .015], 0xd8ae65);
      x += w + .026;
    }
  }
  const lamp = group(root, [-3.28, .08, -1.18]);
  cylinder(lamp, [0, .08, 0], .57, .16, brass);
  ball(lamp, [0, .15, 0], [.48, .13, .48], pine);
  cylinder(lamp, [0, .96, 0], .062, 1.57, brass);
  cylinder(lamp, [0, .52, 0], .11, .62, brass);
  ball(lamp, [0, 1.65, 0], [.14, .14, .14], brass);
  for (const side of [-1, 1]) {
    rod(lamp, [0, 1.62, 0], [side * .84, 1.8, .26], .035, brass);
    rod(lamp, [side * .84, 1.8, .26], [side * .84, 2.12, .3], .035, brass);
  }
  const green = new T.MeshStandardMaterial({ color: 0x175340, roughness: .16, emissive: 0x08241b });
  ball(lamp, [0, 2.13, .32], [.88, .38, .47], green);
  ball(lamp, [0, 1.98, .34], [.91, .15, .5], brass);
  ball(lamp, [0, 1.92, .34], [.9, .13, .5], new T.MeshBasicMaterial({ color: 0xffe5ab }));
  const glow = new T.PointLight(0xffd690, 8, 4.8);
  glow.position.set(0, 1.76, .36);
  lamp.add(glow);
  const chain = group(lamp, [-.6, 2, .53]);
  cylinder(chain, [0, -.32, 0], .012, .62, brass);
  ball(chain, [0, -.65, 0], [.04, .067, .04], brass);
  const dust = new T.BufferGeometry();
  const motes = Float32Array.from({ length: 240 }, (_, i) => random() * [3.7, 2.1, 1.85][i % 3]);
  dust.setAttribute("position", new T.BufferAttribute(motes, 3));
  const specks = new T.Points(dust, new T.PointsMaterial({ color: 0xffecab, opacity: .46, size: .013, transparent: true, depthWrite: false }));
  lamp.add(specks);
  const pen = group(root, [-3.04, .104, -.096]);
  pen.rotation.y = -.193;
  const barrel = cylinder(pen, [0, 0, 0], .064, 1.49, iron);
  barrel.rotation.z = PI / 2;
  for (const x of [-.704, .466, .523, .713]) cylinder(pen, [x, 0, 0], .068, .04, brass).rotation.z = PI / 2;
  rod(pen, [-.667, .07, 0], [-.29, .07, 0], .018, brass);
  cone(pen, [.846, 0, 0], .062, .219, brass).rotation.z = -PI / 2;
  const press = group(root, [3.17, .078, -.94]);
  box(press, [0, .08, 0], [1.16, .16, 1.4], iron, true);
  box(press, [0, .198, .07], [.92, .08, .95], brass, true);
  cylinder(press, [0, .24, .12], .4, .04, 0x8f3527);
  cylinder(press, [0, .84, -.47], .11, 1.52, iron);
  box(press, [0, 1.46, -.15], [.38, .28, .9], iron, true);
  cylinder(press, [0, 1.46, .12], .23, .47, brass);
  const stamp = group(press, [0, 0, .12]);
  cylinder(stamp, [0, 1.49, 0], .078, 1.64, steel);
  cylinder(stamp, [0, .7, 0], .37, .15, brass);
  cylinder(stamp, [0, .62, 0], .31, .066, red);
  ball(stamp, [0, 2.36, 0], [.23, .19, .23], 0x52251b);
  for (let i = 0; i < 8; ++i) cylinder(stamp, [0, .84 + i * .049, 0], .104, .02, brass);
  const ruler = group(interior, [0, .091, .36]);
  box(ruler, [0, 0, 0], [7.92, .025, .07], brass);
  for (let i = -15; i <= 15; ++i) box(interior, [i * .25, .107, .36], [.009, .004, .026], oak);
  const tags = [...new Set(first.records.filter(r => r.source === "LoanRow").map(r => String(r.values!.book)))];
  const books = tags.map((book, index) => {
    const holder = group(root, [(index - (tags.length - 1) / 2) * 2.31, .091, -1.07]);
    holder.rotation.y = (index % 2 ? -.06 : .055);
    const cover = index ? 0x344152 : 0x89342b;
    for (const y of [.045, .39]) box(holder, [0, y, 0], [2.04, .09, 2.36], cover, true);
    for (let i = 0; i < 7; ++i) box(holder, [0, .106 + .04 * i, 0], [1.92, .039, 2.21], i % 3 ? 0xf5e1b8 : 0xd7be92);
    cylinder(holder, [-.972, .22, 0], .213, 2.35, cover).rotation.x = PI / 2;
    for (const z of [-1, -.86, .86, 1]) cylinder(holder, [-.972, .22, z], .218, .04, brass).rotation.x = PI / 2;
    for (const side of [-1, 1]) {
      box(holder, [.1, .439, side * 1.04], [1.57, .008, .018], brass);
      box(holder, [.1 + side * .78, .439, 0], [.018, .008, 2.095], brass);
    }
    box(holder, [.6, .23, 1.25], [.16, .022, .34], 0xc39948);
    const title = sign(holder, [.1, .454, 0], 1.47, 1.92, index ? "#314153" : "#782a25", "#ffe4ad", PI / 2);
    bundle(holder);
    return { holder, title, book, id: "" };
  });
  for (const b of books) pick(b.holder, () => { if (b.id) choose(b.id, "loans"); });
  const slips = Array.from({ length: first.example ? 3 : 5 }, (_, index) => {
    const holder = group(root, [3.17, .36, -.81]);
    box(holder, [0, 0, 0], [1.46, .029, 1.63], cream);
    const label = sign(holder, [0, .019, 0], 1.446, 1.624, "#fff0cb", "#273e42", PI / 2);
    const seal = cylinder(holder, [.46, .047, .72], .088, .045, red);
    const slip = { holder, label, seal, row: undefined as RecordRow | undefined, index, target: new T.Vector3(), stamping: false };
    pick(holder, () => {
      if (!slip.row) return;
      focus = slip.row.key;
      record(slip.row.source, focus);
    });
    return slip;
  });
  bundle(interior);
  let byEvent = false, focus = "", previous = -1, elapsed = 0, moment = first, pressKey = "";
  function update(m: Moment) {
    const changed = previous !== m.index;
    moment = m;
    previous = m.index;
    const loans = objects(m, "loans", "Book");
    for (const b of books) {
      const output = loans.find(e => tag(e) === b.book);
      b.id = output?.id ?? "";
      b.title.write("Book " + b.book, output ? property(output, "borrower") || "Returned" : "?", output ? "Your result" : "No result");
    }
    const active = m.records.filter(r => r.source === "LoanRow" && r.values);
    if (changed) {
      elapsed = 0;
      pressKey = focus = m.changes.find(r => r.source === "LoanRow" && r.values)?.key ?? "";
    }
    const ordered = [...active].sort((a, b) => byEvent ? Number(a.values!.tick) - Number(b.values!.tick)
      : (a.received ?? "").localeCompare(b.received ?? ""));
    for (const slip of slips) {
      const row = active[slip.index];
      slip.holder.visible = !!row;
      if (!row) { slip.row = undefined; continue; }
      const p = row.values!;
      if (changed) slip.stamping = row.key === pressKey;
      slip.row = row;
      const event = "05:" + String(p.tick).padStart(2, "0");
      const receipt = row.received?.slice(11, 16) ?? "?";
      slip.label.write(p.book + "   " + (byEvent ? event : receipt), String(p.borrower || "Returned"),
        byEvent ? "Received " + receipt : "Event " + event);
      slip.target.set((ordered.indexOf(row) - (ordered.length - 1) / 2) * 1.565, .119, 1.51);
      if (slip.stamping && elapsed < .38) slip.holder.position.set(3.17, .294, -.81);
      else if (changed) slip.holder.position.copy(slip.target);
    }
  }
  update(first);
  return {
    update,
    actions: {
      "By event time": () => { byEvent = true; update(moment); },
      "By receipt time": () => { byEvent = false; update(moment); },
      "Read the slips": () => view([0, 5.46, 3.7], [0, 0, 1.42], 47),
      "Whole desk": overview,
    },
    frame(t, dt) {
      elapsed += dt;
      chain.rotation.z = .064 * sin(2.8 * t) * (.65 + .32 * sin(t * .38));
      specks.position.set(-.37 + .13 * cos(t * .39), .153 + .079 * sin(t), .12);
      specks.rotation.y = .08 * sin(t * .77);
      stamp.position.y = pressKey ? -.344 * max(0, 1 - abs(elapsed - .2) * 5.65) : 0;
      for (const b of books) {
        const lift = b.id && b.id === moment.selected ? .21 : .091;
        b.holder.position.y = T.MathUtils.damp(b.holder.position.y, lift, 8, dt);
      }
      for (const s of slips) {
        const selected = s.row?.key === focus;
        if (dt === 0 && s.stamping) {
          s.stamping = false;
          s.holder.position.copy(s.target);
        }
        s.seal.visible = selected && (!s.stamping || elapsed > .2);
        if (s.stamping && elapsed < .38) continue;
        s.target.y = selected ? .21 : .119;
        if (s.stamping) {
          const u = min(1, (elapsed - .38) / .49);
          s.holder.position.set(3.17, .294, -.81).lerp(s.target, u * u * (3 - 2 * u));
          s.holder.position.y += sin(PI * u) * .62;
          if (u === 1) s.stamping = false;
        } else s.holder.position.lerp(s.target, 1 - Math.exp(-dt * 7));
        s.holder.rotation.x = T.MathUtils.damp(s.holder.rotation.x, selected ? .13 : 0, 8, dt);
        s.holder.rotation.y = .031 * sin(s.index * 5 + 1);
      }
    },
  };
}

export function town(stage: Stage, first: Moment): Exhibit {
  const inside = first.number === 10;
  for (const light of stage.scene.children) {
    if (light instanceof T.HemisphereLight) {
      light.intensity = inside ? .48 : .85;
      light.color.setHex(inside ? 0xffeab8 : 0xcceeff);
      light.groundColor.setHex(inside ? 0x947577 : 0xd4b698);
    }
    if (light instanceof T.DirectionalLight) {
      light.position.set(-7.5, 8.5, 3.5);
      light.color.setHex(0xffe5bf);
      light.intensity = inside ? 1.98 : 2.95;
      light.shadow.normalBias = .003;
      light.shadow.radius = 3;
    }
  }
  stage.scene.environmentIntensity = inside ? .38 : .5;
  return first.number === 16 ? railway(stage, first) : first.number === 14 ? streets(stage, first) : library(stage, first);
}

function island(stage: Stage, kit: ReturnType<typeof bench>, station = false) {
  const { box, ball, form, leaf, cylinder, cone, bundle, random } = kit;
  const coast = group(stage.root);
  stage.scene.background = new T.Color(0xe7ddbf);
  stage.scene.fog = new T.Fog(0xe7ddbf, 13, 34);
  const sea = new T.MeshStandardMaterial({ color: 0x388483, roughness: .32, metalness: .1 });
  box(coast, [0, -.67, 0], [110, .22, 110], sea);
  const bank = station ? 8 : 5.6;
  box(coast, [0, -.39, 0], [bank * 2, .48, 8.7], 0x635948, true);
  box(coast, [0, -.22, 0], [bank * 2 + .07, .34, 8.64], 0xa99473, true);
  box(coast, [0, -.087, 0], [bank * 2, .15, 8.55], 0x858e48, true);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 32; i++) {
      const a = tau * (i + .3 * j) / 32;
      const h = 2.8 + random() * 4;
      const ridge = form(coast, leaf, [sin(a) * (23 + j * 8), -.88, cos(a) * (23 + j * 8)], [5, h, 4.23],
        j ? 0x6e867b : 0x528071);
      ridge.rotation.set(.18 * random(), a, .26 * random());
    }
  }
  function tree(x: number, z: number, h: number, evergreen: boolean) {
    cylinder(coast, [x, .36 * h, z], .05 * h, .72 * h, 0x674228);
    const green = [0x377457, 0x699341, 0x406b3d, 0x849a4d, 0xb18a3f];
    if (evergreen) {
      for (let i = 0; i < 3; ++i)
        cone(coast, [x, (.42 + i * .21) * h, z], (.23 - i * .04) * h, h * .52, [0x254f3b, 0x366247, 0x527c4a][i]);
    } else {
      const hue = Math.floor(random() * green.length);
      for (let i = 0; i < 7; ++i) {
        const r = .24 * h;
        form(coast, leaf, [x + (random() - .5) * r, h * (.64 + random() * .28), z + (random() - .5) * r],
          [r, r * 1.07, r], green[i < 5 ? hue : 1]).rotation.y = i * 2.21;
      }
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = (random() - .5) * 22, z = -10 - random() * 6;
    form(coast, leaf, [x, -.9, z], [2.8, 1.25 + random() * .4, 3.15], 0x748753);
    tree(x, z, 1.32 + random() * 1.81, true);
  }
  for (let side of [-1, 1]) {
    for (let i = 0; i < 52; i++) {
      const s = .15 + random() * .34;
      const x = (random() - .5) * bank * 2;
      form(coast, leaf, [x, -.32, side * (4.22 + random() * .22)], [s, s * .86, s],
        random() > .5 ? 0x797765 : 0x595d53).rotation.set(random(), random(), random());
    }
    for (let i = 0; i < (station ? 5 : 7); ++i)
      tree(side * ((station ? 5.25 : 1.43) + i * .56), -3.25 - random() * .6, 1 + random() * 1.23, i % 3 !== 0);
    if (!station) for (let i = 0; i < 6; ++i) tree(side * (bank - .65), -2.1 + i * .87, .85 + random() * 1.48, i % 2 === 0);
    if (!station) for (let i = 0; i < 120; ++i) {
      const x = side * (2.85 + random() * (bank - 3)), z = random() * 7 - 3.5;
      const r = .055 + .11 * random();
      form(coast, leaf, [x, .036, z], [1.35 * r, .79 * r, r], random() < .5 ? 0x768534 : 0x526d38);
      if (i % 4 === 0) ball(coast, [x, r + .045, z], [.055, .05, .055], i % 3 ? 0xffce55 : 0xc83b36);
    }
  }
  const ripples = group(stage.root);
  for (let i = 0; i < 210; ++i) {
    const x = (random() - .5) * 30, z = (random() - .5) * 18;
    if (Math.abs(x) > bank + .75 || Math.abs(z) > 4.5)
      box(ripples, [x, -.542, z], [.14 + .83 * random(), .01, .018 + random() * .038], i % 4 ? 0x66a4a0 : 0xadcab5);
  }
  bundle(ripples);
  bundle(coast);
  return (time: number) => {
    ripples.position.x = sin(time * .65) * .42;
    ripples.scale.z = 1 + sin(time * .9) * .034;
  };
}

function bicycle(stage: Stage, kit: ReturnType<typeof bench>) {
  const { cylinder, rod, ball, box, steel, brass, bundle } = kit;
  const bike = group(stage.root);
  const rims = [-.54, .54].map(x => {
    const wheel = group(bike, [x, .34, 0]);
    const tire = new T.Mesh(new T.TorusGeometry(.312, .034, 8, 40), new T.MeshStandardMaterial({ color: 0x242622 }));
    wheel.add(tire);
    cylinder(wheel, [0, 0, 0], .048, .17, steel).rotation.x = PI / 2;
    for (let i = 0; i < 10; i++) rod(wheel, [0, 0, 0], [.307 * cos(i * tau / 10), .307 * sin(i * tau / 10), 0], .009, 0xb6bcb7);
    bundle(wheel);
    return wheel;
  });
  for (const side of [-1, 1]) {
    rod(bike, [-.54, .34, .06 * side], [-.17, .77, .06 * side], .024, red);
    rod(bike, [-.54, .34, .06 * side], [0, .32, .06 * side], .024, red);
    rod(bike, [.54, .34, .06 * side], [.39, .84, .045 * side], .026, iron);
    rod(bike, [-.53, .34, .095 * side], [-.56, .73, .095 * side], .014, iron);
  }
  rod(bike, [0, .32, 0], [-.2, .89, 0], .034, red);
  rod(bike, [0, .32, 0], [.44, .7, 0], .034, red);
  rod(bike, [-.14, .75, 0], [.4, .76, 0], .032, red);
  rod(bike, [.4, .79, 0], [.36, .98, 0], .022, steel);
  rod(bike, [.36, .98, -.27], [.36, .98, .27], .025, iron);
  ball(bike, [-.2, .87, 0], [.19, .035, .12], oak);
  cylinder(bike, [0, .32, 0], .12, .06, brass).rotation.x = PI / 2;
  box(bike, [-.62, .888, 0], [.46, .36, .37], 0xba5721, true);
  box(bike, [-.62, 1.085, 0], [.5, .065, .42], 0x66391d, true);
  for (let i = 0; i < 3; ++i)
    box(bike, [-.73 + i * .088, 1.13, 0], [.055, .19, .31], cream).rotation.z = .18 - i * .12;
  ball(bike, [.5, .84, 0], [.087, .087, .072], brass);
  const rider = group(bike, [-.17, .88, 0]);
  rider.rotation.z = -.28;
  ball(rider, [0, .22, 0], [.19, .33, .214], 0x243c59);
  box(rider, [0, .27, 0], [.36, .11, .415], 0xe0ab40, true);
  cylinder(rider, [0, .48, 0], .143, .09, 0xc69064);
  ball(rider, [.034, .646, 0], [.179, .21, .176], 0xd29a72);
  ball(rider, [.201, .626, 0], [.048, .043, .043], 0xbb7e54);
  ball(rider, [-.048, .686, 0], [.139, .166, .192], 0x513529);
  cylinder(rider, [.025, .804, 0], .214, .148, 0x274663);
  cylinder(rider, [.025, .776, 0], .219, .039, 0xe1ab36);
  ball(rider, [.18, .754, 0], [.15, .022, .19], iron);
  const legs = [-1, 1].map(side => {
    ball(rider, [.155, .682, .121 * side], [.021, .022, .022], iron);
    ball(rider, [.032, .617, .166 * side], [.037, .049, .03], 0xd29a72);
    rod(rider, [0, .393, .19 * side], [.202, .164, .237 * side], .074, 0x243c59);
    rod(rider, [.202, .164, .237 * side], [.473, .229, .237 * side], .061, 0x355473);
    ball(bike, [.36, .98, .235 * side], [.069, .064, .063], 0x503127);
    const leg = group(bike);
    const thigh = cylinder(leg, [0, 0, 0], .082, .36, 0x35343d);
    const shin = cylinder(leg, [0, 0, 0], .065, .36, 0x35343d);
    const knee = ball(leg, [0, 0, 0], [.082, .082, .082], 0x35343d);
    const boot = ball(leg, [0, 0, 0], [.13, .06, .074], 0x39261b);
    const crank = cylinder(leg, [0, 0, 0], .019, .13, steel);
    return (phase: number) => {
      const x = .13 * side * cos(phase), y = .37 - .13 * side * sin(phase), z = side * .165;
      boot.position.set(x + .026, y, z);
      crank.position.set(x * .5, .32 + (y - .37) * .5, z);
      crank.rotation.z = PI / 2 - phase;
      const hx = -.14, hy = .913, d = Math.hypot(x - hx, y - hy);
      const reach = Math.sqrt(max(0, .36 ** 2 - d ** 2 / 4)) / d;
      const kx = (x + hx) / 2 + (hy - y) * reach, ky = (y + hy) / 2 + (x - hx) * reach;
      knee.position.set(kx, ky, z);
      thigh.position.set((hx + kx) / 2, (hy + ky) / 2, z);
      thigh.rotation.z = Math.atan2(kx - hx, hy - ky);
      shin.position.set((kx + x) / 2, (ky + y) / 2, z);
      shin.rotation.z = Math.atan2(x - kx, ky - y);
    };
  });
  bundle(rider);
  bundle(bike);
  return { bike, ride(distance: number) {
    const phase = distance / .52;
    legs.forEach(move => move(phase));
    rims.forEach(wheel => { wheel.rotation.z = -distance / .34; });
    rider.rotation.x = .064 * sin(phase);
    rider.position.y = .88 + .015 * sin(2 * phase);
  } };
}

function streets(stage: Stage, first: Moment): Exhibit {
  const kit = bench(), sea = island(stage, kit);
  const { box, cylinder, cone, ball, brass, rod, bundle, random, steam } = kit;
  const { root, view, choose, record, pick } = stage;
  const overview = () => view([.17, 8.55, 9.42], [0, .53, .12], 34);
  overview();
  const district = group(root);
  const layout: [string, number, number, number, number][] = [
    ["Quay", -3.58, .92, .47, 0xb04c35], ["Mill", -2.95, -1.86, .29, 0x426675],
    ["Gate", 0, -2.92, 0, 0x9a4932], ["Hill", 2.95, -1.86, -.3, 0x556451], ["Pier", 3.58, .92, -.47, 0x85482e],
  ];
  const spots = new Map<string, T.Vector3>();
  const crossing = group(root);
  cylinder(crossing, [0, 0, 0], 1.48, .06, 0xb9ac8d);
  const windmill = group(root);
  const smoke: ((t: number) => void)[] = [];
  const houses = layout.map(([street, x, z, angle, tiles], index) => {
    const cottage = group(district, [x, 0, z]);
    cottage.rotation.y = angle;
    const walls = group(cottage);
    const h = index % 2 ? 1.43 : 1.24;
    const stone = [0xe3b46f, 0xe4d8b9, 0xced2bc, 0xe9cfa4, 0xe8cf97][index];
    box(walls, [0, .095, 0], [1.96, .2, 1.52], 0x7a7262);
    box(walls, [0, h / 2 + .16, 0], [1.76, h, 1.27], stone);
    for (const side of [-1, 1]) {
      const roof = group(cottage, [0, h + .424, .395 * side]);
      roof.rotation.x = side * .608;
      box(roof, [0, 0, 0], [2.1, .12, 1.04], tiles);
      for (let i = -6; i <= 6; i++) box(roof, [i * .156, .066, 0], [.031, .02, 1.02], tiles);
      for (let i = -2; i <= 2; ++i) box(roof, [0, .079, i * .196], [2.12, .027, .035], tiles);
      bundle(roof);
      for (let i = 0; i < 9; i++)
        box(walls, [side * .82, h + .15 + i * .058, 0], [.11, .068, 1.29 * (1 - i / 9)], stone);
      box(walls, [side * .8, .8, .66], [.078, 1.28, .05], oak);
      const wx = side * .51;
      box(walls, [wx, .8, .66], [.41, .54, .04], 0x704730);
      box(walls, [wx, .8, .7], [.33, .46, .07], index === 2 ? 0xfad78e : 0x3b565d);
      box(walls, [wx, .8, .75], [.038, .47, .024], cream);
      box(walls, [wx, .81, .75], [.34, .035, .024], cream);
      box(walls, [wx, .52, .751], [.47, .07, .18], oak);
      for (let j = -1; j <= 1; ++j) ball(walls, [wx + j * .115, .6, .815], [.056, .069, .058], j ? red : 0x6e8036);
    }
    box(walls, [0, .56, .68], [.37, .83, .096], pine);
    ball(walls, [-.104, .54, .74], [.03, .03, .03], brass);
    box(walls, [0, .083, .79], [.74, .16, .38], 0x9b8c72);
    box(walls, [0, h + .75, 0], [2.12, .09, .12], tiles);
    box(walls, [.62, h + .73, -.33], [.22, .68, .21], 0x865038);
    box(walls, [.62, h + 1.05, -.33], [.29, .081, .26], 0x65442f);
    if (index % 2 === 0) smoke.push(steam(cottage, [.62, h + 1.1, -.33], .43, 1.23, 0xf0dfc3));
    if (street === "Mill") {
      cone(walls, [-.98, 1.48, -.04], .65, 2.87, 0xe7d3b0);
      cone(walls, [-.98, 2.68, -.04], .46, .79, tiles);
      cottage.add(windmill);
      windmill.position.set(-.98, 2.53, .72);
      for (let i = 0; i < 4; ++i) {
        const arm = group(windmill);
        arm.rotation.z = i * PI / 2;
        box(arm, [.069, .668, 0], [.185, .753, .038], cream);
        rod(arm, [0, 0, .016], [0, 1.08, .016], .028, oak);
      }
      ball(windmill, [0, 0, .07], [.108, .108, .085], brass);
    }
    const plate = sign(cottage, [0, h + .34, .86], 1.62, .77, "#173e42", "#ffebbb", .58);
    const marker = box(cottage, [0, h + .34, .823], [1.71, .857, .017], brass);
    marker.rotation.x = -.58;
    const post = group(cottage, [.75, 0, .995]);
    cylinder(post, [0, .316, 0], .046, .625, oak);
    box(post, [0, .71, 0], [.31, .31, .32], red, true);
    box(post, [0, .75, .173], [.217, .033, .027], iron);
    const flag = box(post, [.19, .877, 0], [.045, .28, .2], 0xffb648);
    const site = new T.Vector3(x, 0, z);
    const length = site.length();
    spots.set(street, site.clone().setLength(length - 1.28));
    const path = group(crossing);
    path.rotation.y = Math.atan2(x, z);
    box(path, [0, 0, length / 2], [1, .047, length], 0xbba886);
    for (let side of [-1, 1]) {
      for (let d = 1.57; d < length - .65; d += .23)
        box(path, [side * .494, .046, d], [.104, .1, .213], random() < .6 ? 0x8c806b : 0xa79c87);
    }
    bundle(path);
    bundle(walls);
    return { cottage, street, plate, flag, marker };
  });
  const { bike, ride } = bicycle(stage, kit);
  bike.scale.setScalar(.66);
  const shadows = group(root);
  const contact = new T.Mesh(new T.CircleGeometry(1, 36), new T.MeshBasicMaterial({ color: 0x482919, opacity: .22, transparent: true, depthWrite: false }));
  contact.rotation.x = -PI / 2;
  contact.scale.set(.63, .153, 1);
  shadows.add(contact);
  const letters = Array.from({ length: 7 }, () => {
    const envelope = group(root);
    box(envelope, [0, 0, 0], [1.26, .063, .94], 0xf6e4c0, true);
    for (const s of [-1, 1]) rod(envelope, [s * .57, .04, -.426], [0, .04, -.147], .015, 0xad915f);
    const wax = cylinder(envelope, [0, .07, -.187], .113, .057, red);
    const proof = sign(envelope, [0, .045, .179], 1.2, .504, "#f6e3c3", "#2a3939", PI / 2);
    return { envelope, proof, wax };
  });
  const sorter = group(root, [0, 0, 3.02]);
  box(sorter, [0, .282, 0], [9.72, .25, 1.26], oak, true);
  for (const x of [-4.36, 4.36, 0]) box(sorter, [x, .104, 0], [.19, .21, 1.13], 0x583420);
  box(sorter, [0, .411, 0], [9.54, .036, 1.14], 0x304f4b);
  const route = group(root);
  const dots = Array.from({ length: 16 }, () => cylinder(route, [0, 0, 0], .048, .025, 0xffe499));
  let moment = first, trip = 0, elapsed = 0, traveled = 0, revision = -1;
  let active: RecordRow[] = [], homes = new Map<string, string>();
  let road: T.CatmullRomCurve3 | undefined, pickup: T.CatmullRomCurve3 | undefined;
  function send(index: number, collect = false) {
    if (!active.length) return;
    trip = index % active.length;
    elapsed = 0;
    const data = active[trip].values!;
    const a = spots.get(homes.get(String(data.sender))!), b = spots.get(homes.get(String(data.receiver))!);
    if (!a || !b) return;
    const start = bike.position.clone().setY(0);
    const throughSquare = (p: T.Vector3, q: T.Vector3) => new T.CatmullRomCurve3([
      p, p.clone().multiplyScalar(.55), p.clone().add(q).multiplyScalar(.13), q.clone().multiplyScalar(.55), q,
    ]);
    pickup = collect && start.distanceTo(a) > .2 ? throughSquare(start, a) : undefined;
    road = throughSquare(a, b);
    dots.forEach((p, i) => { p.position.copy(road!.getPointAt((i + .5) / dots.length)); p.position.y = .056; });
    houses.forEach(h => { h.flag.visible = h.street === homes.get(String(data.receiver)); });
  }
  function change(index: number) {
    send(index, true);
    const item = active[trip];
    if (!item) return;
    const signed = objects(moment, "post", "Receipt").find(r => tag(r) === item.values!.seal);
    const output = signed ?? objects(moment, "town", "Letter").find(r => tag(r) === item.key);
    if (output) choose(output.id, signed ? "post" : "town");
    record(item.source, item.key);
  }
  letters.forEach((l, i) => pick(l.envelope, () => change(i)));
  pick(bike, () => change(trip));
  for (const h of houses) pick(h.cottage, () => {
    const node = objects(moment, "post", "Street").find(s => tag(s) === h.street);
    const resident = objects(moment, "town", "Resident").find(r => property(r, "street") === h.street);
    if (node) choose(node.id, "post");
    else if (resident) choose(resident.id, "town");
    const i = active.findIndex(r => homes.get(String(r.values!.receiver)) === h.street);
    if (i >= 0) send(i, true);
  });
  function update(m: Moment) {
    const changed = m.index !== revision;
    const picked = moment.selected !== m.selected;
    revision = m.index;
    moment = m;
    homes = new Map(m.records.filter(r => r.source === "AddressRow").map(r => [r.key, String(r.values!.street)]));
    active = m.records.filter(r => r.source === "LetterRow");
    const post = m.graphs.find(g => g.id === "post");
    const receipts = objects(m, "post", "Receipt");
    const selected = [...receipts, ...objects(m, "town", "Letter")].find(e => e.id === m.selected);
    const pair = post?.relationships.find(r => r.id === m.selected && r.type === "Writes");
    const sender = post?.entities.find(e => e.id === pair?.source);
    const receiver = post?.entities.find(e => e.id === pair?.target);
    for (const h of houses) {
      const street = post?.entities.find(e => e.type === "Street" && tag(e) === h.street);
      const sent = post?.relationships.filter(e => e.type === "Writes" && e.source === street?.id);
      const total = sent?.reduce((sum, e) => sum + Number(property(e, "total")), 0) ?? 0;
      const residents = [...homes.keys()].filter(name => homes.get(name) === h.street);
      h.marker.visible = !!street && (street.id === m.selected || street === sender || street === receiver);
      h.plate.write("", h.street, residents.join(" · ") + (street ? "  /  " + total + " sent" : ""));
    }
    letters.forEach((l, i) => {
      const row = active[i];
      l.envelope.visible = !!row;
      if (!row) return;
      const { seal } = row.values!;
      l.envelope.position.set((i - (active.length - 1) / 2) * 1.34, .48, 3.02);
      l.envelope.rotation.y = .031 * sin(i * 3 + 1);
      l.wax.visible = !!seal;
      const printed = receipts.find(e => tag(e) === seal);
      l.proof.write("", row.key + (printed ? " · " + tag(printed) : ""), "");
    });
    const next = active.findIndex(r => selected ? r.key === tag(selected) || r.values!.seal === tag(selected)
      : sender && receiver && homes.get(String(r.values!.sender)) === tag(sender) && homes.get(String(r.values!.receiver)) === tag(receiver));
    if (changed) {
      const fresh = active.findIndex(r => m.changes.some(c => c.key === r.key && c.source === r.source && r.values?.seal));
      send(max(0, fresh));
    } else if (picked && next >= 0 && next !== trip) send(next, true);
  }
  update(first);
  return {
    update, actions: {
      "Next letter": () => change(trip + 1),
      "At street level": () => view([.28, 2.12, 8.5], [0, 1.16, -.8], 39),
      "Above town": overview,
    },
    frame(t, dt) {
      sea(t);
      windmill.rotation.z = -.37 * t - .06 * sin(t * .8);
      smoke.forEach(puff => puff(t));
      if (!road) return;
      const path = pickup ?? road;
      const duration = max(.01, path.getLength() / (pickup ? 1.54 : 1.12));
      const distance = min(duration, max(0, elapsed - .45));
      elapsed += dt;
      const next = min(duration, max(0, elapsed - .45));
      const u = T.MathUtils.smoothstep(next, 0, duration);
      traveled += (u - T.MathUtils.smoothstep(distance, 0, duration)) * path.getLength();
      bike.position.copy(path.getPointAt(u));
      bike.position.y = .041;
      const direction = path.getTangentAt(u);
      const turn = -Math.atan2(direction.z, direction.x) - bike.rotation.y;
      bike.rotation.y += Math.atan2(sin(turn), cos(turn)) * min(1, dt * 10);
      shadows.position.set(bike.position.x, .035, bike.position.z);
      shadows.rotation.y = bike.rotation.y;
      route.visible = !pickup;
      ride(traveled / bike.scale.x);
      letters.forEach((l, i) => {
        const selected = i === trip;
        l.envelope.position.y = T.MathUtils.damp(l.envelope.position.y, selected ? .66 : .48, 7, dt);
        l.envelope.rotation.x = T.MathUtils.damp(l.envelope.rotation.x, selected ? .235 : 0, 7, dt);
      });
      if (pickup && elapsed > duration + .5) { pickup = undefined; elapsed = 0; }
      else if (elapsed > duration + 1.35) send(trip + 1, true);
    },
  };
}

function locomotive(stage: Stage, kit: ReturnType<typeof bench>, track: number, color: number, tag: string, cargo: string) {
  const { box, rod, cylinder, ball, brass, steel, bundle, steam } = kit;
  const body = group(stage.root, [track * -.92, .134, track * 1.53]);
  body.rotation.y = track > 0 ? 0 : PI;
  const axle = (x: number, y: number, r: number, driven: boolean) => {
    cylinder(body, [x, y, 0], .051, .92, iron).rotation.x = PI / 2;
    for (const side of [-1, 1]) {
      const wheel = group(body, [x, y, side * .44]);
      cylinder(wheel, [0, 0, 0], r, .096, iron).rotation.x = PI / 2;
      cylinder(wheel, [0, 0, .052 * side], r * .88, .03, 0x542c26).rotation.x = PI / 2;
      for (let i = 0; i < 6; i++) {
        box(wheel, [0, 0, .076 * side], [r * 1.76, .031, .018], driven ? 0xc24f37 : 0x707675).rotation.z = i * PI / 6;
      }
      cylinder(wheel, [0, 0, .095 * side], r * .26, .044, steel).rotation.x = PI / 2;
      bundle(wheel);
    }
  };
  for (const x of [-1.35, -.61, .13, .87]) axle(x, .349, .348, true);
  axle(1.582, .22, .216, false);
  box(body, [0, .636, 0], [3.95, .223, .87], iron);
  box(body, [0, .751, 0], [3.94, .095, 1.29], 0x952a1d);
  box(body, [0, .824, 0], [3.98, .072, 1.29], iron);
  box(body, [1.91, .518, 0], [.154, .34, 1.4], red);
  for (const side of [-1, 1]) {
    cylinder(body, [2.04, .54, .463 * side], .09, .24, iron).rotation.z = PI / 2;
    cylinder(body, [2.16, .54, .463 * side], .172, .067, iron).rotation.z = PI / 2;
    box(body, [-.252, .335, .569 * side], [2.39, .071, .045], steel, true);
    box(body, [1.22, .44, .571 * side], [.851, .061, .06], steel, true).rotation.z = .183;
    cylinder(body, [1.57, .518, .512 * side], .159, .419, iron).rotation.z = PI / 2;
    for (const x of [-1.35, -.61, .13, .87]) cylinder(body, [x, .335, .587 * side], .046, .058, brass).rotation.x = PI / 2;
    rod(body, [-.861, 1.331, side * .451], [1.675, 1.331, side * .451], .019, brass);
  }
  for (let i = -4; i <= 4; i++) rod(body, [1.925, .409, i * .13], [2.31, .104, i * .161], .025, iron);
  box(body, [2.29, .105, 0], [.085, .079, 1.41], 0x303b40);
  const barrel = (x: number, r: number, length: number, paint: Surface) =>
    cylinder(body, [x, 1.209, 0], r, length, paint).rotation.z = PI / 2;
  barrel(.323, .423, 2.356, color);
  for (const x of [-.81, -.34, .185, .829, 1.23]) barrel(x, .432, .048, brass);
  barrel(1.5, .437, .546, 0x303536);
  barrel(1.79, .373, .091, iron);
  barrel(1.852, .31, .049, 0x3f4845);
  barrel(1.894, .073, .078, brass);
  for (let i = 0; i < 10; i++)
    ball(body, [1.881, 1.209 + .277 * cos(tau * i / 10), .277 * sin(tau * i / 10)], [.022, .024, .024], steel);
  for (const [x, r] of [[-.32, .163], [.427, .19]]) {
    cylinder(body, [x, 1.687, 0], r, .208, brass);
    ball(body, [x, 1.79, 0], [r, .102, r], brass);
  }
  cylinder(body, [1.489, 1.875, 0], .141, .64, iron);
  cylinder(body, [1.489, 2.087, 0], .202, .153, 0x292827);
  cylinder(body, [1.489, 2.169, 0], .213, .038, brass);
  cylinder(body, [1.489, 2.193, 0], .177, .018, 0x13161b);
  const lamp = new T.MeshBasicMaterial({ color: 0xffdf92 });
  cylinder(body, [1.802, 1.774, 0], .12, .231, brass).rotation.z = PI / 2;
  cylinder(body, [1.92, 1.774, 0], .092, .013, lamp).rotation.z = PI / 2;
  const windows = new T.MeshStandardMaterial({ color: 0x35494a, emissive: 0xf0a44c, emissiveIntensity: .45 });
  box(body, [-1.356, .976, 0], [1.032, .477, 1.145], color);
  box(body, [-1.827, 1.532, 0], [.059, .806, 1.097], color);
  box(body, [-.888, 1.53, 0], [.067, .81, 1.096], color);
  for (const side of [-1, 1]) {
    for (const x of [-1.825, -1.37, -.895])
      box(body, [x, 1.582, side * .54], [.087, .86, .083], color);
    for (const x of [-1.573, -1.124])
      box(body, [x, 1.536, side * .51], [.417, .598, .036], windows);
    for (const y of [1.208, 1.893])
      box(body, [-1.357, y, side * .548], [1.04, .052, .105], brass);
    rod(body, [-1.945, .831, .587 * side], [-1.945, 1.603, .587 * side], .02, brass);
    const number = sign(body, [-1.354, 1.029, .585 * side], .65, .288, "#1e3634", "#ffdf93");
    number.mesh.rotation.y = side < 0 ? PI : 0;
    number.write("", tag, "");
  }
  for (let i = -4; i <= 4; ++i)
    box(body, [-1.363, 2.071 - .0066 * i * i, i * .153], [1.284, .134, .187], iron).rotation.x = i * .084;
  const wagon = group(body, [-2.934, 0, 0]);
  for (const x of [-3.427, -2.45]) axle(x, .24, .24, false);
  box(wagon, [.16, .449, 0], [2.07, .148, .84], iron);
  box(wagon, [0, .548, 0], [1.77, .117, 1.224], oak);
  for (const x of [-.394, .394]) {
    box(wagon, [x, .981, 0], [.746, .817, 1.051], 0xb77d3e, true);
    for (const y of [.667, .847, 1.017, 1.192, 1.375]) box(wagon, [x, y, 0], [.779, .036, 1.08], 0x784026);
    for (const i of [-1, 1]) box(wagon, [x + .249 * i, .979, 0], [.065, .85, 1.105], 0x413c2e);
  }
  const label = sign(wagon, [0, 1.003, .561 * track], .976, .442, "#eee0bd", "#1e3532");
  label.mesh.rotation.y = track > 0 ? 0 : PI;
  label.write("", cargo, "");
  bundle(wagon);
  bundle(body);
  const chimney = steam(body, [1.489, 2.203, 0], .73, 1.78, 0xfff7db);
  const exhaust = steam(body, [1.69, .471, track * .67], .28, .73, 0xf9ffe8);
  return { body, idle(time: number) {
    chimney(time);
    exhaust(time * 1.6);
    windows.emissiveIntensity = .55 + .035 * sin(time * 8.18) + .04 * sin(time * 11.87);
  } };
}

function railway(stage: Stage, first: Moment): Exhibit {
  const kit = bench(), sea = island(stage, kit, true);
  const { box, cylinder, rod, ball, brass, steel, random, form, leaf, bundle } = kit;
  const { root, view, pick, choose, record } = stage;
  const overview = () => view([.55, 7.5, 10.24], [0, 1.05, .041], 35.5);
  overview();
  const yard = group(root);
  for (const track of [1, -1]) {
    const z = 1.53 * track;
    box(yard, [0, .009, z], [16, .041, 1.92], 0x7a7267);
    for (let i = -22; i <= 22; ++i) box(yard, [i * .351, .054, z], [.185, .086, 1.41], i % 3 ? 0x513f33 : 0x645142);
    for (const side of [1, -1]) {
      box(yard, [0, .092, z + side * .435], [16, .074, .077], steel);
      for (let i = 0; i < 235; i++) {
        const w = .024 + .071 * random();
        form(yard, leaf, [(random() - .5) * 16, .053, z + side * (.67 + random() * .31)], [w, w * .47, w * .72],
          random() < .5 ? 0x736d61 : 0x978c79);
      }
    }
    box(yard, [0, .088, 3.24 * track], [16, .201, 1.63], 0xaa9b7d);
    for (let i = -10; i <= 10; ++i) box(yard, [i * .782, .193, 2.562 * track], [.759, .046, .284], cream);
  }
  box(yard, [0, .054, 0], [16, .163, 1.06], 0x998a72);
  for (let i = -12; i <= 12; ++i) box(yard, [i * .648, .14, 0], [.627, .048, .991], 0xc9b994);
  const panel = group(root, [0, 2.466, -3.69]);
  panel.rotation.x = -.28;
  for (const x of [-3.28, 3.28]) {
    box(panel, [x, -1.294, -.112], [.154, 2.43, .154], iron);
    box(panel, [x, -1.191, -.11], [.2, .086, .212], brass);
  }
  box(panel, [0, 0, 0], [8.8, 1.255, .193], oak, true);
  box(panel, [0, 0, .086], [8.65, 1.127, .078], 0x152c30);
  for (const y of [-.563, .563]) box(panel, [0, y, .141], [8.611, .039, .034], brass);
  const stations: Record<string, Point> = {
    Port: [-3.76, 0, .152], Mill: [-2.41, .275, .152], Oak: [-2.41, -.269, .152],
    Hill: [-1.17, 0, .152], Gate: [0, 0, .152], Lake: [1.28, 0, .152], Bay0: [2.61, 0, .152], Pier: [3.938, 0, .152],
  };
  const lights = Object.entries(stations).map(([name, at]) => {
    const signal = group(panel, at);
    const rim = cylinder(signal, [0, 0, .025], .159, .085, brass);
    rim.rotation.x = PI / 2;
    const bulb = new T.MeshBasicMaterial({ color: 0x294249 });
    ball(signal, [0, 0, .087], [.127, .127, .074], bulb);
    sign(signal, [0, name === "Mill" ? .168 : -.222, .08], .83, .24, "#163237", "#f9dfad").write("", name, "");
    return { signal, bulb, rim, name, current: undefined as Entity | undefined };
  });
  function connect(row: RecordRow) {
    const a = stations[String(row.values!.start)], b = stations[String(row.values!.end)];
    const path = group(panel);
    const lamp = new T.MeshBasicMaterial({ color: 0xf8d879 });
    const pulse = ball(path, [0, 0, 0], [.072, .072, .042], lamp);
    if (a && b) rod(path, a, b, .028, 0xe3caa3);
    pick(path, () => record(row.source, row.key));
    return { path, pulse, a, b, key: row.key, end: String(row.values!.end) };
  }
  const paths = new Map<string, ReturnType<typeof connect>>();
  const trains = first.records.filter(r => r.source === "TrainRow").map((r, i) => {
    const row = r.values!, track = row.station === "Port" ? 1 : -1;
    const { body, idle } = locomotive(stage, kit, track, track === 1 ? 0x155046 : 0x8a3329, r.key, String(row.shipment));
    const height = track > 0 ? 1.28 : 1.59;
    const board = group(root, [track > 0 ? 3.05 : -3.12, height, track > 0 ? 1.59 : -1.863]);
    board.rotation.y = -.17 * track;
    for (const x of [-.993, .993]) {
      cylinder(board, [x, -(height + .443) / 2, -.14], .064, height - .651, iron);
      cylinder(board, [x, .18 - height, -.14], .136, .201, steel);
    }
    const signboard = group(board);
    signboard.rotation.x = -.416;
    box(signboard, [0, 0, 0], [2.69, 1.441, .167], 0x392718, true);
    const frame = box(signboard, [0, 0, .081], [2.742, 1.5, .013], brass);
    const screen = sign(signboard, [0, 0, .089], 2.556, 1.319, "#0c1c22", "#f4dea0");
    const mast = group(root, [1.462 * track, .132, 1.711 * track]);
    cylinder(mast, [0, .938, 0], .049, 1.866, 0x263230);
    for (const y of [.219, .586, .952, 1.317]) cylinder(mast, [0, y, 0], .054, .157, cream);
    box(mast, [0, 1.761, 0], [.374, .697, .164], iron, true);
    const bulbs = [0, 1].map(k => {
      const bulb = new T.MeshBasicMaterial({ color: 0x47504b });
      ball(mast, [0, 1.612 + .298 * k, .085], [.116, .116, .063], bulb);
      return bulb;
    });
    const slip = group(root, [track > 0 ? 2.954 : -5.44, track > 0 ? .547 : .598, track > 0 ? 2.795 : -1.318]);
    slip.rotation.x = -.91;
    box(slip, [0, 0, 0], [1.926, .63, .045], cream);
    const stamp = sign(slip, [-.186, 0, .025], 1.506, .562, "#f8e7bd", "#233333");
    cylinder(slip, [.734, 0, .056], .149, .062, red).rotation.x = PI / 2;
    return { body, idle, mast, board, frame, screen, bulbs, slip, stamp, r, row, track, index: i };
  });
  for (const side of [1, -1]) {
    for (const z of [3.051, -.02]) {
      const x = side * 6.539;
      cylinder(yard, [x, 1.196, z], .057, 2.1, iron);
      cylinder(yard, [x, .447, z], .104, .856, iron);
      ball(yard, [x, 2.212, z], [.222, .29, .222], new T.MeshBasicMaterial({ color: 0xffe2a3 }));
      cylinder(yard, [x, 2.462, z], .253, .077, iron);
      ball(yard, [x, 2.539, z], [.101, .092, .101], brass);
    }
  }
  bundle(yard);
  let moment = first;
  for (const train of trains) {
    const inspect = () => {
      const result = objects(moment, "board", "Board").find(e => tag(e) === train.r.key);
      const service = objects(moment, "signals", "Train").find(e => tag(e) === train.r.key);
      if (result) choose(result.id, "board");
      else if (service) choose(service.id, "signals");
      else record("TrainRow", train.r.key);
    };
    pick(train.body, inspect);
    pick(train.board, inspect);
    pick(train.mast, inspect);
    pick(train.slip, () => {
      const receipt = objects(moment, "post", "Receipt").find(e =>
        property(e, "shipment") === train.row.shipment && property(e, "event") === train.row.event);
      if (receipt) choose(receipt.id, "post");
      const letter = moment.records.find(r => r.source === "LetterRow" && r.values?.seal &&
        r.values.shipment === train.row.shipment && r.values.event === train.row.event);
      if (letter) record(letter.source, letter.key);
    });
  }
  for (const l of lights) pick(l.signal, () => {
    if (l.current) choose(l.current.id, "board");
    else {
      const local = objects(moment, "signals", "Station").find(e => tag(e) === l.name);
      if (local) choose(local.id, "signals");
    }
  });
  function update(m: Moment) {
    moment = m;
    const boards = objects(m, "board", "Board"), signals = objects(m, "board", "Signal");
    for (const l of lights) {
      l.current = signals.find(e => tag(e) === l.name);
      const alarm = property(l.current, "alarm");
      const local = objects(m, "signals", "Station").find(e => tag(e) === l.name);
      const highlighted = !!m.selected && (m.selected === local?.id || m.selected === l.current?.id);
      l.rim.scale.x = l.rim.scale.z = highlighted ? .215 : .159;
      l.bulb.color.setHex(alarm === "1" ? 0xff693f : alarm === "0" ? 0x78d3ab : property(local, "alarm") === "1" ? 0xefbc58 : 0x344348);
    }
    for (const line of m.records) if (line.source === "LineRow" && !paths.has(line.key)) paths.set(line.key, connect(line));
    for (const p of paths.values()) {
      p.path.visible = !!p.a && !!p.b && m.records.some(r => r.source === "LineRow" && r.key === p.key);
      p.pulse.visible = signals.some(e => tag(e) === p.end && property(e, "alarm") === "1");
    }
    for (const t of trains) {
      const data = boards.find(e => tag(e) === t.r.key);
      const permit = property(data, "aspect");
      const departure = property(data, "departure");
      t.screen.write(t.r.key + "   " + t.row.event + "   " + t.row.shipment, permit || "?",
        departure ? "Departure " + departure.toLowerCase() : "No result", permit ? permit === "Hold" ? "#ff9678" : "#98e6b5" : "#ddd3a1");
      t.bulbs[0].color.setHex(permit === "Clear" ? 0x69e995 : 0x293630);
      t.bulbs[1].color.setHex(permit === "Hold" ? 0xff4926 : 0x412a27);
      const receipt = objects(m, "post", "Receipt").find(e => property(e, "shipment") === t.row.shipment && property(e, "event") === t.row.event);
      const train = objects(m, "signals", "Train").find(e => tag(e) === t.r.key);
      t.frame.visible = !!m.selected && [data?.id, train?.id, receipt?.id].includes(m.selected);
      t.slip.position.y = (t.track > 0 ? .547 : .598) + (receipt && m.selected === receipt.id ? .101 : 0);
      const letter = m.records.find(r => r.source === "LetterRow" && r.values?.seal &&
        r.values.shipment === t.row.shipment && r.values.event === t.row.event);
      t.slip.visible = !!letter;
      t.stamp.write("", "Receipt " + letter?.values?.seal, "");
    }
  }
  update(first);
  return {
    update,
    actions: {
      "Port platform": () => view([3.729, 2.94, 9.443], [.6, 1.274, 1.692], 35),
      "Lake platform": () => view([-3.35, 5.4, 4.661], [-.57, 1.02, -1.922], 36.8),
      "Signal box": () => view([0, 5.33, 3.5], [0, 2.465, -3.694], 39.5),
      "Both trains": overview,
    },
    frame(time) {
      sea(time);
      for (const t of trains) t.idle(time + 1.75 * t.index);
      for (const p of paths.values()) if (p.path.visible && p.pulse.visible) {
        p.pulse.position.set(...p.b).lerp(position(p.a), time * .86 % 1);
        p.pulse.position.z += .074;
      }
    },
  };
}
