import * as THREE from "three";
import { fishLength, reef, schoolSize, type Fish, type Pond } from "./ecosystem";

type Heron = Pond["heron"];
type Point = [number, number, number];
type Section = [number, number, number, number];
const { sin, cos, PI, exp } = Math;
const { lerp, smoothstep } = THREE.MathUtils;
const tau = PI * 2;
const V = THREE.Vector3;
const c = (hex: number, light = 1) => new THREE.Color(hex).multiplyScalar(light);
const unit = (n: number) => (sin(123.4 * n + 5.3) * 973.81) % 1;
const sides = [-1, 1];

function surface() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const grid = (along: number, across: number, sample: (u: number, v: number) => [Point, THREE.Color]) => {
    const first = positions.length / 3;
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const [p, color] = sample(i / along, j / across);
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
      if (i && j) {
        const k = first + i * (across + 1) + j, l = k - across - 1;
        indices.push(l - 1, l, k, l - 1, k, k - 1);
      }
    }
  };
  const oval = (center: Point, r: Point, hex: number, n = 12) => grid(n / 2, n, (u, v) =>
    [[center[0] + r[0] * cos(PI * u), center[1] + r[1] * sin(PI * u) * cos(tau * v), center[2] + r[2] * sin(PI * u) * sin(tau * v)], c(hex)]);
  const tube = (path: Point[], radius: (t: number) => number, hex: number, n = 8) => {
    const line = new THREE.CatmullRomCurve3(path.map(p => new V(...p)));
    grid(path.length * 3, n, (t, v) => {
      const tangent = line.getTangent(t);
      const axis = Math.abs(tangent.z) < .9 ? new V(0, 0, 1) : new V(1, 0, 0);
      axis.cross(tangent).normalize().applyAxisAngle(tangent, tau * v);
      return [line.getPoint(t).addScaledVector(axis, radius(t)).toArray(), c(hex, .84 + .16 * sin(tau * v))];
    });
  };
  const finish = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };
  return { grid, oval, tube, finish };
}

function profile(rows: Section[]) {
  const upper = new THREE.CatmullRomCurve3(rows.map(([x, top, , width]) => new V(x, top, width)));
  const lower = new THREE.CatmullRomCurve3(rows.map(([x, , bottom]) => new V(x, bottom, 0)));
  return (t: number, angle: number, puff = 0): Point => {
    const a = upper.getPoint(t), b = lower.getPoint(t);
    return [a.x, (a.y + b.y) / 2 + ((a.y - b.y) / 2 + puff) * cos(angle), (a.z + puff) * sin(angle)];
  };
}

function plumage() {
  const p = surface();
  const torso = profile([
    [-.263, .681, .679, .001], [-.235, .77, .582, .078], [-.183, .824, .495, .124],
    [-.10, .848, .457, .154], [.018, .815, .413, .155], [.12, .746, .375, .134],
    [.251, .612, .348, .081], [.344, .435, .319, .038], [.392, .326, .31, .013],
  ]);
  p.grid(52, 36, (t, v) => {
    const a = tau * v, [x, y, z] = torso(t, a);
    const bib = x < -.188 || (x < -.122 && (Math.abs(z) < .098 || y < .58));
    const base = bib ? 0xe7dbbd : x > .167 ? 0x2c3945 : y < .494 || x < -.126 ? 0x1d2c3b : 0x758599;
    return [[x, y, z], c(base, .91 + .1 * unit(v * 500 + t))];
  });
  for (const side of sides) {
    for (let row = 0; row < 5; row++) for (let j = 0; j < 17; j++) {
      const fraction = j / 16, k = side * 357 + row * 96 + j;
      const start = .32 + row * .112 - .04 * sin(PI * fraction);
      const end = .53 + row * .111 + .054 * sin(PI * fraction) - .078 * fraction + .012 * unit(k);
      const angle = .16 + fraction * 2.29 - .061 * (row % 2);
      const hue = row === 4 ? 0x354654 : row === 3 ? 0x536478 : row === 2 ? 0x73869a : 0x8699ad;
      p.grid(8, 4, (u, v) => {
        const fold = Math.pow(sin(PI * u), .59);
        const w = (2 * v - 1) * fold;
        const a = side * (angle + .18 * w - .058 * u + .46 * sin(PI * fraction) * u + .022 * unit(k + 2));
        const t = lerp(start, Math.min(.99, end), u);
        const puff = .002 + .0037 * (5 - row) + .003 * (1 - Math.abs(w)) + .004 * u;
        const edge = v === 0 || u === 1;
        return [torso(t, a, puff), c(hue, (1 + .19 * unit(k) + .16 * w) * (edge ? 1.49 : 1) * (.61 + .39 * u))];
      });
    }
    for (let i = 0; i < 104; i++) {
      const j = side * i + 138, u = (i % 26) / 26;
      const a = .19 + 1.37 * u, t = .327 + .037 * (i % 4) + .034 * unit(j);
      const length = .18 + .17 * (.5 + .5 * unit(j + 1)) * (1 - u * u);
      const shade = u > .83 ? 0x535f6b : i % 3 === 1 ? 0xe1e1db : 0xb7c4ca;
      p.grid(7, 1, (s, v) => {
        const [x, y, z] = torso(t + length * s, side * (a + .46 * s), .021 + .015 * s);
        return [[x, y - s * s * (.034 + .022 * unit(j + 2)) + (v - .5) * .0046 * (1 - s), z], c(shade, .73 + .29 * unit(j) + .31 * s)];
      });
    }
    for (let i = 0; i < 38; i++) {
      const j = i * side + 933, offset = .093 * (i / 38);
      const y0 = .704 + .093 * unit(j), length = .12 + .127 * (unit(j + 12) + 1) / 2;
      const x = -.243 + .056 * (i / 38) + unit(j - 2) * .012;
      p.grid(7, 2, (u, v) =>
        [[x - .017 * sin(u * PI) + u * u * (.036 + .022 * unit(j + 2)) + .01 * (v - .5) * (1 - u),
          y0 - length * u, side * (offset + .035 * sin(u * PI / 2))], c(i % 6 === 0 ? 0x28323a : 0xfff4d9, .7 + .2 * unit(j) + .2 * u)]);
    }
    p.tube([[-.155, .754, side * .136], [-.133, .782, side * .128], [-.083, .782, side * .14]], t => .012 * sin(PI * t), 0xa85f3c);
  }
  return p.finish();
}

function shanks() {
  const legs = surface();
  for (const side of sides) {
    const x = side * .068, z = side * .059;
    const ankle: Point = [.049 + x * .56, .207, z], foot: Point = [x, -.148, z * 1.42];
    legs.tube([[-.029 + x * .58, .56, z], [-.023 + x * .56, .406, z], ankle], t => .012 + .004 * (1 - t), 0x967b60);
    legs.oval([-.027 + x * .59, .452, z], [.027, .061, .027], 0x8e563b);
    legs.oval(ankle, [.021, .031, .019], 0x625954);
    legs.tube([ankle, foot], t => .012 + .003 * cos(tau * t), 0x584f45);
    for (let i = 1; i < 33; i++) {
      const t = i / 33;
      const r = .0125 + .003 * cos(tau * t);
      legs.oval([lerp(ankle[0], x, t), lerp(.207, -.148, t), lerp(z, foot[2], t)], [r, .002, r], 0x8c785e, 6);
    }
    for (let i = -1; i <= 2; i++) {
      const dx = i === 2 ? .083 : i === 0 ? -.153 : -.109;
      const dz = i === 2 ? 0 : i * .079;
      legs.tube([foot, [x + .6 * dx, -.151, foot[2] + .6 * dz], [x + dx, -.163, foot[2] + dz]], t => .011 * (1 - .87 * t), 0x69573c);
    }
  }
  return legs.finish();
}

function crown() {
  const h = surface(), eyes = surface();
  const skull = profile([
    [-.058, .014, -.032, .021], [-.032, .034, -.046, .042], [.006, .048, -.047, .051],
    [.041, .052, -.043, .056], [.077, .046, -.045, .047], [.11, .022, -.027, .028], [.121, .001, 0, .004],
  ]);
  h.grid(50, 48, (t, v) => {
    const a = tau * v, [x, y, z] = skull(t, a);
    const crown = smoothstep(y, .006 + .003 * sin(x * 47), .014 + .003 * sin(x * 47)) * (1 - smoothstep(y, .043 - x * .134, .05 - x * .134));
    const lores = x < .009 && y < .011 && y > -.017 && x > -.057;
    return [[x, y, z], c(lores ? 0x34413b : 0xfffaeb, .91 + .11 * unit(t * 12 + v * 354)).lerp(c(0xb7a89a), smoothstep(x, .018, .091) * (1 - smoothstep(y, .009,.028))).lerp(c(0x101c32), crown)];
  });
  for (const side of sides) {
    eyes.oval([0, 0, side * .0485], [.014, .014, .0068], 0x161a16, 20);
    eyes.oval([-.001, 0, side * .052], [.011, .011, .005], 0xffca40, 20);
    eyes.oval([-.002, .0004, side * .056], [.0058, .0058, .0022], 0x090f13, 16);
    eyes.oval([-.004, .003, side * .058], [.00175, .00175, .0008], 0xffffff, 8);
    for (let i = 0; i < 2; i++) {
      const tail = .265 + i * .019 + side * .009;
      h.tube([[.016, .031, side * .042], [.093, .029, side * .028], [.151, .003, side * .029],
        [tail - .038, -.057, side * .036], [tail, -.157 - i * .032, side * .042]], t => .0078 * (1 - t) ** 2 + .0005, 0x192639);
    }
  }
  for (const upper of [true, false]) {
    const bill = profile(upper ? [
      [-.286, -.017, -.018, .0004], [-.207, -.005, -.016, .009], [-.101, .006, -.012, .015], [-.042, .016, -.0115, .023], [-.008, .002, -.009, .010],
    ] : [
      [-.286, -.018, -.0183, .0004], [-.207, -.017, -.027, .008], [-.101, -.013, -.036, .013], [-.042, -.013, -.034, .023],
    ]);
    h.grid(28, 12, (t, v) => {
      const pt = bill(t, tau * v);
      const shade = c(upper ? 0xe9a42c : 0xfab854).lerp(c(upper ? 0x595645 : 0xde8534), smoothstep(t, .1, .86));
      return [pt, shade.multiplyScalar(1.1 + .16 * cos(tau * v))];
    });
  }
  for (const side of sides) h.tube([[-.116, -.002, side * .014], [-.092, .001, side * .0165], [-.06, .005, side * .02]], t => .0023 * sin(PI * t), 0x3e2718);
  h.tube([[-.286, -.017, 0], [-.133, -.013, 0], [-.012, -.011, 0]], t => .001 + .013 * t, 0x65412c);
  return [h.finish(), eyes.finish()];
}

export function greatBlueHeron(root: THREE.Group) {
  const bird = new THREE.Group();
  bird.name = "Heron";
  root.add(bird);
  const down = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87, side: THREE.DoubleSide });
  down.onBeforeCompile = shader => {
    shader.vertexShader = "attribute vec3 vane; varying vec3 fibre;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      fibre = vane;
    `);
    shader.fragmentShader = `
      varying vec3 fibre;
      float barb(vec2 v) {
        vec3 p = fract(vec3(v.xyx) * vec3(.1031,.103,.0973));
        p += dot(p,p.yxz+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float downNoise(vec2 v) {
        vec2 f = smoothstep(vec2(0.),vec2(1.),fract(v)), i = floor(v);
        return mix(mix(barb(i),barb(i+vec2(1.,0.)),f.x),mix(barb(i+vec2(0.,1.)),barb(i+1.),f.x),f.y);
      }
    ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 st = vec2(fibre.x*67., (fibre.y+fibre.x*.88-fibre.z*.24)*306.);
      float grain = downNoise(st) * .37 + .25*downNoise(st*2.);
      outgoingLight *= .68 + grain;
      vec3 sun = normalize((viewMatrix * vec4(4.,3.,-10.,0.)).xyz);
      float rim = pow(1. - abs(dot(normal,normalize(vViewPosition))),2.7);
      float edge = rim * smoothstep(-.25,.45,dot(normal,sun));
      outgoingLight += vec3(1.,.64,.31) * (.31+diffuseColor.rgb) * edge;
      #include <opaque_fragment>
    `);
  };
  const body = new THREE.Mesh(plumage(), down);
  const [skull, iris] = crown();
  const head = new THREE.Mesh(skull, down);
  const eyes = new THREE.Mesh(iris, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .24, side: THREE.DoubleSide }));
  head.add(eyes);
  const length = 38, around = 36;
  const p = surface();
  const hackles = surface();
  for (const side of sides) for (let i = 0; i < 60; i++) {
    const j = i + 91 * side, delta = unit(j + 7);
    const spread = .045 * i / 60, height = .144 + .073 * delta, d = .044 - spread * .5;
    hackles.grid(7, 2, (t, v) => {
      const width = .006 * (1 - t) ** .48;
      const sweep = (.053 + .012 * unit(j - 2)) * sin(.68 * PI * t);
      return [[-d + .117 * t * t - sweep + width * (v - .5),
        .017 * unit(j) - height * t, side * spread * (1 + 1.21 * t) + width * sin(v * PI)],
        c(i % 11 === 1 ? 0x3c3534 : i % 4 ? 0xf5ecd7 : 0xbfaf9d, .81 + unit(j) * .225 + t * .23)];
    });
  }
  const collar = new THREE.Mesh(hackles.finish(), down);
  p.grid(length, around, (t, v) => {
    const a = v * tau;
    const chin = cos(a) > .62 - .11 * cos(6 * t);
    const fleck = chin && t < .68 && .4 * cos(a * 14) - cos(44 * a + 3 * t) + .6 * cos(17 * t) > .9;
    const color = c(fleck ? 0x352c2b : chin ? 0xfff6e5 : 0xb4a395, .87 + .098 * unit(37 * v + t * 5));
    if (!chin) color.lerp(c(0xe9e0ce), .67 * smoothstep(t, .66, 1) + .95 * (1 - smoothstep(t,.12,.39)));
    const r = (.052 + .054 * exp(-4.8 * t) - .01 * smoothstep(t, .55, .8) + unit(v + t * 13) * .0016) * (1 - .78 * smoothstep(t,.95,1)) * (.55 + .45 * smoothstep(t, 0, .115));
    return [[t, r * cos(a), r * sin(a) * .88], color];
  });
  const geometry = p.finish();
  const neck = new THREE.Mesh(geometry, down);
  const legs = new THREE.Mesh(shanks(), down);
  bird.add(body, neck, collar, head, legs);
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  const rest = positions.clone();
  const strands = rest.clone();
  for (let i = 0; i < strands.count; i++) {
    const u = rest.getX(i), v = (i % (around + 1)) / around;
    strands.setXYZ(i, u * .54, -u * .475 + v * .61 + .02 * sin(6 * u + 5 * v), 0);
  }
  bird.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    part.castShadow = part.receiveShadow = true;
    if (part.material === down) part.geometry.setAttribute("vane", part === neck ? strands : part.geometry.getAttribute("position"));
  });
  positions.setUsage(THREE.DynamicDrawUsage);
  neck.frustumCulled = false;
  const centerline = new V();
  const rootPos = new V(), targetPos = new V(), pivot = new V(.062, .002, 0), tip = new V(-.286, -.018, 0);
  const sweep = new THREE.Quaternion();
  const pose = new THREE.Euler(0, 0, 0, "YXZ");
  const mid = new V(), bend = new V(), across = new V(), tangent = new V(), point = new V();
  return (time: number, state: Heron, caught: boolean) => {
    const { x, z, alert, strike } = state;
    const s = smoothstep(strike, 0, 1);
    const breath = .003 * sin(time * 1.96);
    const yaw = .23 + .06 * sin(.59 * time);
    bird.rotation.y = yaw;
    bird.position.set(x, 0, z);
    legs.rotation.z = Math.atan((reef - x) / .59);
    legs.scale.y = 1 / cos(legs.rotation.z);
    legs.position.x = .44 * Math.tan(legs.rotation.z);
    body.rotation.z = .38 * s;
    body.position.set(.452 * sin(body.rotation.z), breath + .452 * (1 - cos(body.rotation.z)) - .019 * s, 0);
    const glance = sin(.87 * time) * .07 + Math.atan2(state.aimZ - z, x - state.aimX);
    const face = lerp(.1 * sin(1.41 * time) + glance * .56, glance, s) - yaw;
    const toss = caught ? .76 * sin(PI * smoothstep(strike, 0, .49)) : 0;
    const nod = .32 - .238 * alert + .035 * sin(.83 * time) - toss;
    head.quaternion.setFromEuler(pose.set(0, face, lerp(nod, 1.04, s)));
    eyes.scale.y = 1 - .99 * exp(-Math.pow(((time * .27 % 1) - .51) * 65, 2));
    const reach = -.195 - .078 * (1 - alert) + .013 * sin(time * .69);
    rootPos.set(-.168, .683, 0).applyQuaternion(body.quaternion).add(body.position);
    targetPos.set(state.aimX - x, -.012 - .147 * smoothstep(strike, .66, 1), state.aimZ - z).applyAxisAngle(bird.up, -yaw)
      .add(point.copy(pivot).sub(tip).applyQuaternion(head.quaternion)).sub(rootPos);
    const start = Math.atan2(rootPos.x - reach, .493 + .097 * alert);
    const turn = PI + Math.atan2(targetPos.x, -targetPos.y);
    const angle = lerp(start, turn, s);
    const d = lerp(.465 + .115 * alert + .007 * sin(time * 1.2), Math.hypot(targetPos.x, targetPos.y), s);
    mid.set(-d * sin(angle), d * cos(angle), lerp(face * .094, targetPos.z, s));
    head.position.copy(rootPos).add(mid).sub(point.copy(pivot).applyQuaternion(head.quaternion));
    across.set(0, 0, 1).applyAxisAngle(bird.up, face * .5);
    bend.crossVectors(across, mid).normalize();
    const shift = lerp(.097 - .011 * alert, .036, s);
    const spine = (u: number) => {
      const bulge = shift * (sin(tau * u) + .32 * sin(PI * u));
      tangent.copy(mid).addScaledVector(bend, shift * (tau * cos(tau * u) + .32 * PI * cos(PI * u))).normalize();
      sweep.setFromAxisAngle(bird.up, face * u);
      across.set(0, 0, 1).applyQuaternion(sweep);
      point.crossVectors(across, tangent).normalize();
      across.crossVectors(tangent, point);
      return centerline.copy(rootPos).addScaledVector(mid, u).addScaledVector(bend, bulge);
    };
    for (let i = 0; i <= length; i++) {
      const center = spine(i / length);
      for (let j = 0; j <= around; j++) {
        const k = i * (around + 1) + j, a = rest.getY(k), b = rest.getZ(k);
        positions.setXYZ(k, center.x + a * point.x + b * across.x, center.y + a * point.y + b * across.y, center.z + a * point.z + b * across.z);
      }
    }
    collar.position.copy(spine(.238));
    collar.rotation.set(0, face * .27, .036 * sin(1.17 * time) + s * .83, "YXZ");
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    return head;
  };
}

function shoal(group: THREE.Group) {
  const fish = surface();
  const flank = profile([
    [-.348, .049, -.04, .013], [-.275, .048, -.036, .021], [-.167, .068, -.05, .036],
    [-.065, .097, -.08, .053], [.076, .115, -.099, .067], [.203, .105, -.097, .067],
    [.31, .087, -.077, .056], [.397, .067, -.044, .041], [.471, .022, -.01, .017], [.48, .005, 0, 0],
  ]);
  fish.grid(26, 24, (t, v) => {
    const a = tau * v, pt = flank(t, a);
    const shade = c(0xc9dfda).lerp(c(0x3f5841), smoothstep(cos(a), -.24, .87)).lerp(c(0x2c3b38), smoothstep(cos(a), .87, .98));
    const stripe = Math.abs(cos(a) - .05);
    shade.lerp(c(0x273332), 1 - smoothstep(stripe, .053, .24));
    if (cos(a) > .15 && cos(a) < .48) shade.lerp(c(0xf4e8ac), .61);
    return [pt, shade.multiplyScalar(.95 + .11 * unit(t + v * 113))];
  });
  for (const side of sides) {
    fish.grid(5, 12, (t, v) => {
      const lobe = 1 - (1 - v) ** 2;
      return [[-.30 - t * (.098 + .122 * lobe), side * (.04 * v + t * lobe * .092), .008 * sin(PI * 2 * v)],
        c(v < .95 ? 0xcf9a66 : 0x875f38, (Math.round(v * 12) % 2 ? 1.08 : .76) * (1 - .24 * t))];
    });
    fish.tube([[.272, .054, side * .038], [.251, .012, side * .064], [.24, -.028, side * .0615], [.249, -.06, side * .0435]], t => .004 * sin(PI * t), 0x61777b, 4);
    fish.oval([.356, .03, .047 * side], [.034, .034, .015], 0x28312b, 10);
    fish.oval([.357, .03, .052 * side], [.03, .03, .013], 0xffce5b, 10);
    fish.oval([.362, .03, .058 * side], [.022, .022, .011], 0x0c1519, 10);
    fish.oval([.37, .038, .068 * side], [.006, .006, .003], 0xffffff, 8);
    fish.tube([[.414, .005, side * .038], [.445, .003, .031 * side], [.479, .01, 0]], t => .004 * sin(PI * t), 0x59402b, 4);
    for (const [x, y, reach] of [[.22, -.018, -.14], [.066, -.058, -.074], [-.09, -.04, -.09]]) {
      fish.grid(4, 6, (t, v) => [[x + reach * t - v * .047, y - t * (.023 + .071 * v), side * ((x === .22 ? .064 : .011) + t * (.048 + .011 * sin(PI * v)))],
        c(0xd6985c, .9 + .2 * cos(6 * PI * v))]);
    }
  }
  fish.grid(4, 14, (t, v) => [[.087 - v * .24 - .069 * t, .099 - .027 * v + t * (.032 + .056 * (1 - v) * sin(PI * (v + .12))), .01 * sin(PI * v)],
    c(0x96886b, (.93 + .28 * cos(14 * PI * v)) * (1 - .2 * t))]);
  const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, metalness: .13, roughness: .31 });
  material.onBeforeCompile = shader => {
    shader.uniforms.pondTime = time;
    shader.vertexShader = "varying vec3 scalePoint; attribute vec3 stroke; varying vec3 fishWorld;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      scalePoint = position;
      float phase = stroke.x + position.x * 6.;
      float tail = smoothstep(-.14,.6,-position.x);
      transformed.z += sin(phase) * (.016 + tail * .108) * stroke.y;
      transformed.x += tail * .011 * sin(phase * 2.);
      fishWorld = (instanceMatrix * vec4(transformed, 1.)).xyz;
      vColor.rgb *= mix(vec3(1.), vec3(1.6,1.02,.54), stroke.z * smoothstep(.0,.04,position.y+.009));
    `);
    shader.fragmentShader = "varying vec3 scalePoint; varying vec3 fishWorld; uniform float pondTime;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 p = scalePoint.xy * vec2(47.,62.);
      p.x += .5 * mod(floor(p.y),2.);
      vec2 oval = fract(p)-.5;
      float pearl = 1. - smoothstep(.31,.64, length(oval * vec2(.91,.86)));
      float glint = fract(97.14 * sin(dot(floor(p),vec2(91.432,4.177)))) * 6.28;
      float scales = (1.-smoothstep(.19,.24,scalePoint.x)) * smoothstep(.012,.046,abs(scalePoint.z));
      outgoingLight *= 1. + scales * .24 * (pearl-.47);
      outgoingLight += vec3(.8,.97,1.) * scales * smoothstep(.78, 1., sin(glint + pondTime * 2.3)) * pearl * .061;
      vec2 caustic = fishWorld.xz + fishWorld.y * vec2(.16,-.65);
      float wave = sin(dot(caustic,vec2(18.,-7.))+pondTime) + .43*cos(dot(caustic,vec2(19.,21.))-pondTime*.61);
      outgoingLight *= 1. + smoothstep(.77,1.43,wave) * 1.1;
      float glitter = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      outgoingLight += vec3(.27,.46,.36) * glitter * diffuseColor.rgb;
      #include <opaque_fragment>
    `);
  };
  const g = fish.finish();
  const stroke = new THREE.InstancedBufferAttribute(new Float32Array(schoolSize * 3), 3);
  g.setAttribute("stroke", stroke);
  const school = new THREE.InstancedMesh(g, material, schoolSize);
  school.name = "Minnow";
  school.frustumCulled = false;
  school.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(school);
  const pose = new THREE.Object3D();
  return (t: number, fish: readonly Fish[], bird: Heron, beak: THREE.Mesh | null) => {
    time.value = t;
    school.count = fish.length;
    for (const [i, f] of fish.entries()) {
      const speed = Math.hypot(f.vx, f.vz);
      pose.position.set(f.x, f.y, f.z);
      pose.scale.setScalar(f.length);
      pose.rotation.set(.075 * sin(t * 3.1 + f.id * 3), Math.atan2(-f.vz, f.vx), Math.atan2(f.vy, speed), "YZX");
      pose.updateMatrix();
      school.setMatrixAt(i, pose.matrix);
      stroke.setXYZ(i, t * (11 + sin(f.id * 3.1) * 2) + f.id * 13.2, .44 + Math.min(1, 2.7 * speed), f.id === 0 ? 1 : 0);
    }
    if (beak) {
      const swallow = smoothstep(1 - bird.strike, .56, .984);
      const length = fishLength(bird.watch);
      pose.position.set(lerp(-.245, -.013, swallow), -.019, 0);
      pose.rotation.set(.16 * sin(46 * t), lerp(.74, 0, swallow), -.92 * (1 - swallow) - .15 * sin(31 * t), "YZX");
      pose.scale.setScalar(length * (1 - .95 * swallow));
      pose.updateMatrix();
      beak.updateWorldMatrix(true, false);
      school.setMatrixAt(fish.length, pose.matrix.premultiply(beak.matrixWorld));
      stroke.setXYZ(fish.length, t * 38., 1.13, bird.watch === 0 ? 1 : 0);
      school.count++;
    }
    stroke.needsUpdate = true;
    school.instanceMatrix.needsUpdate = true;
  };
}

export const daphniaLayer = 1;

export function daphniaPosition(id: number, time: number, target: THREE.Vector3) {
  const phase = time * 4.4 + id * 2.73;
  const range = id === 0 ? 0 : id < 22 ? .046 : .67;
  return target.set(
    -.34 + .035 * sin(time * .19) + range * (sin(2.1 * id) + .44 * sin(phase * .13)),
    -.59 + .017 * cos(time * .41) + .0016 * (sin(phase) + .37 * sin(2 * phase)) + range * .43 * cos(1.24 * id + phase * .09),
    1.49 + .037 * cos(time * .22) - (.98 + .51 * cos(id * 3.5) + .17 * cos(time * .42 + id)) * range,
  );
}

function waterFleas(root: THREE.Group) {
  const shell = surface(), body = surface(), antenna = surface();
  const hero = new THREE.Group();
  hero.scale.setScalar(.001);
  shell.oval([.024, .014, 0], [1.116, 1.665, .625], 0xe6daa8, 32);
  shell.oval([-.51, 1.325, 0], [.646, .745, .524], 0xead7b5, 24);
  shell.tube([[.43, -1.34, 0], [.65, -1.87, 0], [.76, -2.75, 0]], t => .205 * (1 - t), 0xe4c07f);
  const lining = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .22, transparent: true, opacity: .17, depthWrite: true });
  lining.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float rim = pow(1.-abs(dot(normal, normalize(vViewPosition))), 2.);
      outgoingLight += vec3(.94,.92,.59) * rim;
      diffuseColor.a += .6 * rim;
      #include <opaque_fragment>
    `);
  };
  hero.add(new THREE.Mesh(shell.finish(), lining));
  body.oval([-.735, 1.704, 0], [.24, .204, .219], 0x1b1b14);
  body.oval([-.799, 1.792, .19], [.052, .043, .046], 0xc5c297);
  body.oval([-.91, 1.347, .006], [.083, .074, .091], 0x343826);
  body.tube([[-.748, 1.03, 0], [-.32, .776, 0], [.189, .416, 0], [.29, -.03, 0],
    [.19, -.49, 0], [.023, -1.11, 0], [-.21, -1.203, 0]], t => .12 - .05 * t, 0x6a6721);
  body.oval([.21, 1.041, 0], [.206, .153, .24], 0x9d5d35);
  for (let i = 0; i < 5; i++) body.oval([.63 + .081 * sin(i), .68 - .299 * i, i % 2 ? -.178 : .147], [.217, .261, .213], 0xbb873f, 18);
  const limb = surface();
  for (const side of sides) {
    limb.tube([[0, 0, .12 * side], [-.81, -.05, .235 * side], [-1.14, -.207, .3 * side]], t => .084 * (1 - t * .75), 0xd2924e);
    for (let k = 0; k < 9; k++) {
      const x = -1.13 + .058 * k;
      limb.tube([[x, -.192 + .018 * k, .28 * side], [x - .071, -.349, .31 * side],
        [x - .082 + k * .009, -.46 - .034 * sin(k), .26 * side]], t => .012 * (1 - t), 0xe6c773, 4);
    }
  }
  body.tube([[.012, 1.61, 0], [.616, 1.135, .01], [.922, .57, .01], [1.05, .146, 0],
    [1.036, -.521, 0], [.761, -1.157, 0], [.455, -1.405, 0]], t => .019 + .018 * sin(t * PI), 0xe7b964);
  for (let i = 0; i < 37; i++) {
    const k = i * 2.42;
    body.oval([.24 * cos(k) + .015, .172 - .289 * sin(k) + .73 * unit(i), .33 * cos(k * 1.39)], [.041,.039,.035], i%3 ? 0x995824 : 0xffdc97, 6);
  }
  const amber = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .3, emissive: 0x241308 });
  const limbs = new THREE.InstancedMesh(limb.finish(), amber, 5);
  const algae = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.027), new THREE.MeshStandardMaterial({ color: 0xcdd769, emissive: 0x343e0b }), 24);
  limbs.frustumCulled = algae.frustumCulled = false;
  hero.add(new THREE.Mesh(body.finish(), amber), limbs, algae);
  antenna.tube([[0, 0, 0], [-.346, .22, .54], [-.68, .37, 1.05]], t => .121 - t * .043, 0xe6b06d);
  for (const side of sides) {
    const y = .32 + side * .38;
    antenna.tube([[-.68, .37, 1.05], [-.952, y, 1.62], [-1.055, y - .103, 1.904]], t => .072 * (1 - t * .55), 0xd59654);
    for (let i = 0; i < 6; i++) antenna.tube([[-1, y - .096, 1.85], [-1.21 - .079 * i, y - .32 + .138 * i, 2.33],
      [-1.55 - .119 * i, y - .879 + .21 * i, 2.722]], t => .021 * (1 - t), 0xf5c783, 5);
  }
  const branches = antenna.finish();
  const arms = sides.map(side => {
    const a = new THREE.Mesh(branches, amber);
    a.scale.z = side;
    a.position.set(-.59, 1.115, side * .354);
    hero.add(a);
    return a;
  });
  const small = surface();
  small.oval([0, 0, 0], [1.071, 1.945, .633], 0xecc382, 8);
  for (const side of sides) small.tube([[-.59, 1.11, side * .3], [-1.28, 1.66, side], [-1.71, 1.33, side * 2.3]], t => .105 * (1-t), 0xefc87e, 4);
  small.oval([-.45, 1.689, 0], [.277, .253, .261], 0x564529, 6);
  small.tube([[.37, -1.274, 0], [.667, -2.261, 0]], t => .12 * (1 - t), 0xefd995, 3);
  const colony = new THREE.InstancedMesh(small.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .45, roughness: .3, depthWrite: false }), 128);
  colony.frustumCulled = false;
  const flea = new THREE.LOD();
  flea.name = colony.name = "Daphnia";
  const far = new THREE.Mesh(colony.geometry, colony.material);
  far.scale.setScalar(.001);
  flea.addLevel(hero, 0);
  flea.addLevel(far, .33);
  flea.traverse(part => part.layers.set(daphniaLayer));
  root.add(colony, flea);
  const pose = new THREE.Object3D();
  return (t: number, abundance: number) => {
    daphniaPosition(0, t, flea.position);
    flea.rotation.set(.083 * cos(t * 3), .17 * cos(t * .67), .18 + .115 * sin(t * 4.4));
    for (const arm of arms) arm.rotation.set(arm.scale.z * .41 * cos(t * 4.4), 0, .37 * sin(4.4 * t));
    const beat = 11.8 * t + .57 * sin(1.8 * t);
    for (let i = 0; i < limbs.count; i++) {
      const phase = beat + .89 * i;
      pose.position.set(.17, .73 - .299 * i, 0);
      pose.rotation.set(.07 * cos(phase), 0, .122 * sin(phase) - .023 * sin(2 * phase));
      pose.scale.set(1 - .054 * i + .043 * cos(phase), 1, 1 + .24 * cos(phase));
      pose.updateMatrix();
      limbs.setMatrixAt(i, pose.matrix);
    }
    for (let i = 0; i < algae.count; i++) {
      const u = (.31 * t + .013 * sin(beat) + .618034 * i) % 1;
      const enter = smoothstep(u, 0, .66), rise = smoothstep(u, .46, 1);
      pose.position.set(lerp(-3.52, -.91, enter) + .19 * rise + .086 * sin(beat + i) * (1 - rise),
        lerp(.94 * sin(i * 2.1) - .52, -.53, enter) + 1.54 * rise,
        lerp(.29 + cos(i * 4.32) * .69, .32, enter) * (1 - rise));
      pose.scale.setScalar((.83 + .23 * cos(i)) * smoothstep(u, 0, .11) * (1 - smoothstep(u, .91, 1)));
      pose.updateMatrix();
      algae.setMatrixAt(i, pose.matrix);
    }
    limbs.instanceMatrix.needsUpdate = algae.instanceMatrix.needsUpdate = true;
    colony.count = Math.round(127 * abundance);
    for (let id = 1; id <= colony.count; id++) {
      daphniaPosition(id, t, pose.position);
      pose.rotation.set(.07 * cos(t * 2 + id), id * 2.69, .31 * sin(t * 4.4 + id));
      pose.scale.setScalar(.00083 + .00024 * sin(3 * id));
      pose.updateMatrix();
      colony.setMatrixAt(id - 1, pose.matrix);
    }
    colony.instanceMatrix.needsUpdate = true;
  };
}

function dragonflies(root: THREE.Group) {
  const thorax = surface(), wing = surface();
  thorax.tube([[-.05, .004, 0], [-.027, -.001, 0], [.007, 0, 0]], t => .0014 + t * .0015, 0x318080);
  for (let i = 0; i < 10; i++) thorax.oval([-.048 + .0047 * i, .003 - i * .00049, 0], [.0006, .0018 + .00012 * i, .0018 + .00012 * i], 0x172e2e, 6);
  thorax.oval([.011, 0, 0], [.012, .0055, .005], 0x226b63);
  for (const side of sides) {
    thorax.oval([.021, .002, side * .0031], [.004, .0044, .0035], 0x51c8ae, 8);
    for (let i = 0; i < 3; i++) thorax.tube([[.007 + .005 * i, 0, side * .003], [.013 * i, -.006, side * .006], [.002 + .009 * i, -.011, side * .005]], () => .00042, 0x152b2d, 4);
  }
  for (const front of sides) wing.grid(14, 4, (u, v) =>
    [[.011 + front * (.004 + u * .014) + (v - .5) * .012 * sin(u * PI) ** .56 - .007 * u,
      .002 * cos(u * PI), .049 * u], c(u > .8 && u < .91 ? 0x465341 : 0xffefbc)]);
  const insect = new THREE.InstancedMesh(thorax.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), 3);
  const film = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .34, depthWrite: false });
  film.forceSinglePass = true;
  const wings = new THREE.InstancedMesh(wing.finish(), film, 6);
  wings.frustumCulled = insect.frustumCulled = false;
  root.add(insect, wings);
  const pose = new THREE.Object3D();
  const flap = new THREE.Matrix4();
  return (time: number) => {
    for (let i = 0; i < 3; i++) {
      const t = time * (.57 + .05 * i) + i * 4.33;
      const x = sin(t) * .84, z = cos(t * 1.82) * .33;
      pose.position.set(-.817 + x - .53 * i, .276 + .121 * sin(t * 1.37) + .038 * sin(t * 5.36), 1.88 - .91 * i + z);
      pose.rotation.set(.23 * sin(t * 1.64), Math.atan2(.6 * sin(t * 1.82), .84 * cos(t)), .191 * cos(t * 1.37), "YZX");
      pose.updateMatrix();
      insect.setMatrixAt(i, pose.matrix);
      for (const side of sides) {
        flap.makeRotationX(side * (.61 * sin(38 * time + 2 * i + sin(t)) - .18) + (side < 0 ? PI : 0));
        wings.setMatrixAt(2 * i + (side > 0 ? 1 : 0), flap.premultiply(pose.matrix));
      }
    }
    insect.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  };
}

function perch(root: THREE.Group) {
  const fish = new THREE.Group(), body = surface();
  fish.name = "Perch";
  root.add(fish);
  const flank = profile([
    [-.351,.037,-.033,.016], [-.278,.052,-.038,.023], [-.124,.111,-.068,.061],
    [.01,.163,-.109,.083], [.165,.177,-.14,.095], [.276,.141,-.124,.083],
    [.36,.102,-.085,.066], [.433,.043,-.042,.041], [.491,.005,-.014,.016],
  ]);
  body.grid(90, 44, (u, v) => {
    const a = tau * v, h = cos(a), p = flank(u, a);
    const tint = c(0xffe6ac).lerp(c(0xcbae49), smoothstep(h, -.72, -.06)).lerp(c(0x30482e), smoothstep(h, .02, .89));
    const band = smoothstep(cos(47 * u + h * .5 + sin(11 * u)), .21, .78) * smoothstep(h, -.58, .51);
    tint.lerp(c(0x142826), .83 * band * (1 - smoothstep(u, .59, .69)));
    return [p, tint.multiplyScalar(.92 + .086 * unit(57 * v + u))];
  });
  for (const side of sides) {
    body.grid(8, 19, (u, v) => [[-.33 - u * (.106 + .128 * Math.sqrt(v)), side * v * (.041 + .104 * u), .005 * sin(v * 9)],
      c(0xe76019, .73 + .27 * cos(v * PI * 19) + .23 * u)]);
    for (const [x, y, depth] of [[.214,.017,.085], [.088,-.088,.025]]) {
      body.grid(8, 16, (u, v) => [[x - .051*v - u * (.065 + .103*v), y - u * (.083 - .043*v + .027*sin(PI*v)),
        side * (depth + u*(.045 + .024*sin(PI*v)) + .008*sin(v*tau))],
        c(x > .18 ? 0xdf933c : 0xf76518, (.78 + .22*cos(PI * 16 * v)) * (1 - .28*u))]);
    }
    body.tube([[.286,.104,side*.046], [.229,.036,side*.096], [.25,-.053,side*.081], [.29,-.089,side*.052]],
      u => .008 * sin(PI*u), 0x546047, 5);
    body.tube([[.405,-.032,side*.044], [.453,-.02,side*.037], [.497,.001,0]], u => .006 * sin(u*PI), 0x3c2d1e);
    body.oval([.357,.044,side*.061], [.042,.042,.021], 0x35382a, 16);
    body.oval([.359,.044,side*.072], [.037,.037,.016], 0xffb42d, 22);
    body.oval([.363,.044,side*.081], [.026,.026,.01], 0x0a1016, 20);
    body.oval([.372,.056,side*.091], [.006,.006,.003], 0xffffff);
  }
  body.grid(8, 14, (u, v) => [[-.101 - .125*v - .061*u, -.034 - u*(.098 - .047*v + .028*sin(PI*v)), .005*sin(v*9)],
    c(0xe75a1d, .84 + .25*cos(v*14*PI))]);
  for (const [start, length, height] of [[.206,.271,.105],[-.078,.164,.06]]) {
    body.grid(7, 48, (u, v) => {
      const x = start - length*v, ray = cos(24 * v * PI);
      const y = flank((x + .351) / .842, 0)[1] - .02;
      return [[x - .043*u, y + u*height*(.58 + .51*sin(PI*v)+.12*ray), .007*sin(PI*v)],
        c(0x92804d, .76 + .36 * ray)];
    });
  }
  const clock = { value: 0 };
  const skin = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, metalness: .16, roughness: .32 });
  skin.onBeforeCompile = shader => {
    shader.uniforms.stroke = clock;
    shader.vertexShader = "uniform float stroke; varying vec3 scales;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      scales = position;
      float bend = smoothstep(-.14,.54,-position.x);
      transformed.z += (.007 + .131*bend)*sin(stroke+position.x*6.);
      transformed.x += .015*bend*sin(stroke*2.+position.x*12.);
    `);
    shader.fragmentShader = "uniform float stroke; varying vec3 scales;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 p = scales.xy*vec2(59.,68.);
      p.x += .5*mod(floor(p.y),2.);
      float silver = 1.-smoothstep(.28,.56,length(fract(p)-.5));
      float skin = smoothstep(.02,.05,abs(scales.z))*(1.-smoothstep(.15,.26,scales.x));
      float shine = .58+.36*sin(dot(floor(p),vec2(73.2,13.4))+stroke*.36);
      float light = sin(scales.x*22.+scales.y*7.+stroke*.142)+.54*cos(scales.y*21.-scales.x*13.-stroke*.09);
      outgoingLight *= 1.+.49*(shine*silver-.28)*skin+.62*smoothstep(.54,1.51,light);
      outgoingLight += vec3(.083,.155,.19)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      #include <opaque_fragment>
    `);
  };
  const model = new THREE.Mesh(body.finish(), skin);
  model.scale.setScalar(.47);
  fish.add(model);
  return { fish, swim(t: number) {
    const a = .323 * t + .17 * sin(.44*t);
    fish.position.set(-.69 + .54 * sin(a), -1.107 + .053 * sin(t*.55), .24 + .47 * cos(a));
    fish.rotation.set(.07*sin(t*.63), Math.atan2(.47*sin(a), .54*cos(a)), .075*cos(t*.55), "YXZ");
    clock.value = t * 7.92 + .87 * sin(t*1.61);
  } };
}

function midgeLarva(root: THREE.Group) {
  const larva = new THREE.Group();
  larva.name = "Midge";
  larva.position.set(-.94, -.835, 1.186);
  larva.scale.setScalar(.001);
  root.add(larva);
  const shell = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .34, emissive: 0x180501 });
  const segments = Array.from({ length: 12 }, (_, i) => {
    const part = surface();
    const radius = .33 + .094*sin(i*.31);
    part.grid(14, 24, (u, v) => {
      const r = radius * (.85 + .15 * sin(PI*u)) * (1 - .062*cos(u*PI*8));
      const pigment = c(i < 2 ? 0xa03515 : 0xce3c1a).lerp(c(0xffb053), .34 + .25*cos(v*tau));
      pigment.multiplyScalar(.86 + .1 * unit(u * 38 + i) - .33 * cos(u*tau));
      return [[(u - .5) * .93, r*cos(v*tau), .86*r*sin(v*tau)], pigment];
    });
    for (const s of sides) {
      part.tube([[-.46,.021,s*radius*.718], [0,.063,s*radius*.847], [.46,.041,s*radius*.717]], () => .028, 0xf39c42);
      for (let j = 0; j < 5; j++)
        part.tube([[-.15,radius*.6,s*radius*.46], [-.27-.046*j,radius+.113,s*.3],
          [-.48-.077*j,radius+.23-.047*j,s*.55]], u => .013*(1-u), 0xf2d896, 4);
    }
    const segment = new THREE.Mesh(part.finish(), shell);
    larva.add(segment);
    return segment;
  });
  const skull = surface();
  skull.oval([.54, .014, 0], [.65, .401, .412], 0x7e350e, 30);
  skull.oval([.466, .113, 0], [.604, .321, .409], 0xbc601a, 28);
  for (const s of sides) {
    skull.oval([.684, .078, s*.372], [.126,.14,.066], 0x18150e, 20);
    skull.oval([.737, .134, s*.417], [.034,.027,.018], 0xf6d396);
    skull.oval([.395, .058, s*.397], [.071,.058,.036], 0x322315);
    skull.tube([[.971,.223,s*.163], [1.173,.415,s*.285], [1.503,.442,s*.33]], t => .047*(1-t), 0xa46b23);
    skull.tube([[.81,-.28,s*.189], [1.091,-.352,s*.15], [1.206,-.299,s*.033]], t => .106*(1-t), 0x331b0d);
    skull.tube([[.018,-.134,s*.104], [.197,-.41,s*.267], [.314,-.489,s*.29]], u => .134-.082*u, 0xe88029);
  }
  const head = new THREE.Mesh(skull.finish(), shell);
  segments.at(-1)!.add(head);
  const filaments = surface(), stem = surface(), bloom = surface();
  stem.tube([[-15,-5,-3],[-7,-2,-1],[-4.4,-.62,0],[-3.4,1,-.4],[-3,7,-3]], u => .57 - u * .32, 0x647837);
  for (let j = 0; j < 48; j++) {
    const x = -7 + .34*j + .24*unit(j), z = -.7 - 1.73 * (1+cos(j*2.58));
    const y = -2.4 + .88 * cos(j * 1.73) + .51 * sin(j*.34);
    const bend = .56*unit(j*.63);
    stem.tube([[x,-10,z-.37],[x+bend,-4.1,z],[x-.318,y-1,z-.11],[x+2*bend,y,z]], u => .106*(1-u*.76),
      j % 2 ? 0x91b541 : 0x598535, 6);
    for (let part = 0; part < 11; part++) {
      const r = .081 + .014 * unit(part + j);
      const a = part / 10, goal: Point = [x + .62*sin(a*4.4 + j*1.45), y - 3.85 + 1.26*a, z + .24*sin(a*3 + j)];
      bloom.oval(goal, [r, .092, r], 0x4c8b23, 10);
      bloom.oval([goal[0]-.021, goal[1]+.014, goal[2]+.034], [r*.62,.063,r*.62], part % 3 ? 0xb9c344 : 0x8ecf2d, 8);
    }
    if (j < 14) {
      const s = j % 2 ? 1 : -1;
      filaments.tube([[1.132,-.172, .122*s], [1.445,-.24+.032*j,.2*s],
        [1.631,-.39+.054*j,s*.28]], u => .026*(1-u), 0xf0cb7a, 4);
    }
  }
  const fan = new THREE.Mesh(filaments.finish(), shell);
  head.add(fan);
  const algae = new THREE.Mesh(bloom.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .3, emissive: 0x14240a }));
  const strands = new THREE.Mesh(stem.finish(), shell);
  algae.name = strands.name = "Algae";
  larva.add(strands, algae);
  larva.traverse(part => part.layers.set(daphniaLayer));
  return { larva, feed(t: number) {
    let x = -4.48, y = -.324;
    for (const [i, segment] of segments.entries()) {
      const u = i / segments.length;
      const tilt = .42 * sin(u*7.7 + t*2.02) + .43*cos(t*.9) * u + .21 - .57*u;
      const dx = .754*cos(tilt), dy = .754*sin(tilt);
      segment.position.set(x + dx/2, y + dy/2, .18 * sin(t*1.3 + u*5));
      segment.rotation.set(.072 * sin(t*.63), 0, tilt);
      x += dx; y += dy;
    }
    head.rotation.z = -.31 + .15*sin(t*3.2);
    fan.rotation.z = .13*sin(t*13.4);
    algae.rotation.z = .019*sin(t*1.9);
  } };
}

export function createWildlife(scene: THREE.Scene, backwater = false) {
  const root = new THREE.Group();
  scene.add(root);
  const heron = greatBlueHeron(root);
  const minnows = shoal(root);
  const daphnia = waterFleas(root);
  const wings = dragonflies(root);
  const predator = backwater ? perch(root) : undefined;
  const midge = backwater ? midgeLarva(root) : undefined;
  return {
    closeUp(view: "Perch" | "Midge" | "Algae", portrait: number) {
      if (view !== "Perch" && midge) {
        const { x, y, z } = midge.larva.position;
        if (view === "Algae") return [x, y-.0056, z+.0026, x, y-.0056, z-.002, 41];
        return [x, y, z + .018 + portrait*.009, x, y, z, 39];
      }
      if (!predator) throw new Error("Select the backwater to see the perch.");
      const { x, y, z } = predator.fish.position;
      const angle = predator.fish.rotation.y, distance = .703 + .366*portrait;
      return [x + distance*sin(angle), y+.052, z + distance*cos(angle), x, y, z, 38];
    },
    animalAt(ray: THREE.Raycaster) {
      for (const { object } of ray.intersectObject(root, true)) {
        for (let part: THREE.Object3D | null = object; part; part = part.parent) if (part.name) return part.name;
      }
    },
    update(time: number, bird: Heron, fish: readonly Fish[], plankton: number) {
      const caught = bird.watch >= 0 && bird.lunge >= 0 && !fish.some(f => f.id === bird.watch);
      const head = heron(time, bird, caught);
      minnows(time, fish, bird, caught ? head : null);
      daphnia(time, plankton);
      wings(time);
      predator?.swim(time);
      midge?.feed(time);
    },
    dispose() {
      scene.remove(root);
      root.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
          if (obj instanceof THREE.InstancedMesh) obj.dispose();
        }
      });
    },
  };
}
