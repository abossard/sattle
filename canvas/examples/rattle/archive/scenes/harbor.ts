import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { valueText, type Entity } from "../../../../src/core/model";
import type { Exhibit, Moment, Point, RecordRow, Stage } from "./stage";

const { sin, cos, min, max, abs, PI } = Math;
const { smoothstep } = THREE.MathUtils;
const tau = 2 * PI, sides = [-1, 1];
const seed = (n: number) => THREE.MathUtils.euclideanModulo(sin(n * 17.51 + 5.8) * 5981, 1);
const slate = 0x1b3942, cream = 0xffe1ad, timber = 0x964d2c, brass = 0xe89840, ink = 0x15232b;
const shade = (tone: number, amount = 1) => new THREE.Color(tone).multiplyScalar(amount);
type Motion = (time: number) => void;

function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const part = new THREE.Group();
  parent.add(part);
  part.position.set(x, y, z);
  return part;
}

function sculpt(parent: THREE.Object3D, material?: THREE.Material) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  function grid(n: number, m: number, sample: (u: number, v: number) => [Point, THREE.Color]) {
    const first = positions.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const [p, color] = sample(i / n, j / m);
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
      if (i && j) {
        const a = first + i * (m + 1) + j, b = a - m - 1;
        indices.push(b - 1, a - 1, a, b - 1, a, b);
      }
    }
  }
  function oval([x, y, z]: Point, [rx, ry, rz]: Point, tint: number, turn = 0, n = 14) {
    const c = cos(turn), s = sin(turn);
    grid(n / 2, n, (u, v) => {
      const a = rx * cos(PI * u), b = ry * sin(PI * u) * cos(tau * v);
      return [[x + c * a - s * b, y + s * a + c * b, z + rz * sin(PI * u) * sin(tau * v)], shade(tint, 1 + .15 * b / ry)];
    });
  }
  function tube(points: Point[], radius: number | ((t: number) => number), tint: number, n = 7) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    grid(points.length === 2 ? 1 : points.length * 3, n, (u, v) => {
      const direction = path.getTangent(u);
      const axis = abs(direction.z) > .92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      axis.cross(direction).normalize().applyAxisAngle(direction, -tau * v);
      return [path.getPoint(u).addScaledVector(axis, typeof radius === "number" ? radius : radius(u)).toArray(), shade(tint)];
    });
  }
  function board(center: Point, size: Point, tint: number, turn: Point = [0, 0, 0]) {
    const rotation = new THREE.Euler(...turn);
    for (let d = 0; d < 3; d++) for (const s of sides) {
      grid(1, 1, (u, v) => {
        const p = new THREE.Vector3();
        p.setComponent(d, s * .5 * size[d]);
        p.setComponent((d + 1) % 3, (u - .5) * size[(d + 1) % 3] * s);
        p.setComponent((d + 2) % 3, (v - .5) * size[(d + 2) % 3]);
        return [p.applyEuler(rotation).add(new THREE.Vector3(...center)).toArray(), shade(tint, .9 + .1 * v)];
      });
    }
  }
  function finish(cast = true) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .76, side: THREE.DoubleSide }));
    mesh.receiveShadow = mesh.castShadow = cast;
    parent.add(mesh);
    return mesh;
  }
  return { grid, oval, tube, board, finish };
}

function plaque(parent: THREE.Object3D, center: Point, width: number, height: number) {
  const sign = document.createElement("canvas");
  sign.height = 112;
  sign.width = Math.round(112 * width / height);
  const ctx = sign.getContext("2d")!;
  const map = new THREE.CanvasTexture(sign);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  mesh.position.set(...center);
  parent.add(mesh);
  let last = "";
  const write = (word: string, bg = "#173c40", fg = "#fff2c8") => {
    if (last === word + bg + fg) return;
    last = word + bg + fg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, sign.width, sign.height);
    ctx.fillStyle = ctx.strokeStyle = fg;
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, sign.width - 10, sign.height - 10);
    ctx.font = "bold 65px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(word, sign.width / 2, sign.height / 2 + 3, sign.width - 40);
    map.needsUpdate = true;
  };
  return { mesh, write };
}

const sunrise = `
float noise(vec2 q) {
  vec2 f = fract(q);
  f = f*f*(3.-2.*f);
  vec2 base = floor(q);
  vec4 k = dot(base,vec2(1.,137.))+vec4(0.,1.,137.,138.);
  vec4 w = fract(sin(k)*43758.5453);
  return mix(mix(w.x,w.y,f.x),mix(w.z,w.w,f.x),f.y);
}
const vec3 sun = normalize(vec3(.285,.094,-1.));
`;

function harborLight({ scene, root }: Stage, storm: boolean) {
  scene.fog = new THREE.FogExp2(storm ? 0x5e8093 : 0x80a1ad, storm ? .065 : .042);
  for (const light of scene.children) {
    if (light instanceof THREE.HemisphereLight) {
      light.intensity = 1.12;
      light.color.set(0xcbe4ff);
      light.groundColor.set(0xcf9872);
    }
    if (light instanceof THREE.DirectionalLight) {
      light.position.set(-5, 7, 4);
      light.intensity = storm ? 1.37 : 2.12;
    }
  }
  const glow = new THREE.DirectionalLight(0xffae59, storm ? 1.25 : 3.25);
  glow.position.set(4, 4, -10);
  root.add(glow);
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { seconds: { value: 0 }, storm: { value: Number(storm) } },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform float seconds, storm;
      varying vec3 ray;
      ${sunrise}
      void main() {
        vec3 d = normalize(ray);
        float h = max(.0,d.y);
        vec2 q = vec2(atan(d.x,-d.z)*4.7,d.y*12.) + vec2(seconds*(.013+.13*storm),.0);
        q.y += .32*noise(q*1.21);
        float cloud = noise(q) + noise(q*2.3)*.48 + noise(q*5.1)*.22 + noise(q*11.)*.11;
        float disk = length(sun-d);
        vec3 sky = mix(vec3(1.67,.58,.18),vec3(.046,.204,.51),smoothstep(.0,.24,h));
        sky = mix(sky,vec3(1.27,.64,.39),.72*smoothstep(.72,1.31,cloud)*smoothstep(.025,.16,h));
        sky += vec3(1.,.63,.24)*(.042/(.012+disk)+7.*(1.-smoothstep(.024,.026,disk)));
        vec3 haze = mix(vec3(.52,.54,.69),vec3(.07,.13,.24),smoothstep(.45,1.45,cloud+1.1*h));
        haze = mix(vec3(.69,.564,.41),haze,smoothstep(.0,.105,h));
        sky = mix(sky,haze,.93*storm);
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), sky);
  dome.frustumCulled = false;
  root.add(dome);

  const sea = new Reflector(new THREE.PlaneGeometry(155, 155), {
    textureWidth: 640, textureHeight: 384, multisample: 0, clipBias: .002,
    shader: {
      name: "Harbor water",
      uniforms: {
        tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, seconds: { value: 0 },
        hulls: { value: [new THREE.Vector4(), new THREE.Vector4()] }, storm: { value: Number(storm) },
      },
      vertexShader: `
        varying vec4 reflected;
        varying vec3 p;
        uniform mat4 textureMatrix;
        void main() {
          p = (modelMatrix * vec4(position,1.)).xyz;
          reflected = textureMatrix * vec4(position,1.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: `
        varying vec4 reflected;
        varying vec3 p;
        uniform float seconds, storm;
        uniform vec4 hulls[2];
        uniform sampler2D tDiffuse;
        ${sunrise}
        void main() {
          vec3 eye = normalize(cameraPosition - p);
          vec2 v = p.xz, slope = vec2(0.);
          float t = seconds;
          float scale = 2.4;
          float a = 1.16, amp = .055+storm*.026;
          float span = length(fwidth(v));
          for (int i=0; i<8; i++) {
            vec2 dir = vec2(.72*cos(a),sin(a));
            float phase = dot(dir,v)*scale - sqrt(9.81*scale)*t;
            slope += dir*amp*cos(phase)*(1.-smoothstep(.8,4.,span*scale));
            scale *= 1.79;
            amp *= .82;
            a += 2.39;
            v += .041*sin(phase);
          }
          vec3 n = normalize(vec3(slope.x,1.,slope.y));
          vec2 at = reflected.xy/reflected.w + slope*vec2(.12,.32);
          vec3 reflection = texture2D(tDiffuse,clamp(at,.001,.999)).rgb;
          float fresnel = .16 + .74*pow(1.-max(0.,dot(n,eye)),3.);
          float ripples = noise(p.xz*vec2(4.,18.)+t*.32);
          vec3 pool = mix(vec3(.009,.093,.115),vec3(.032,.28,.31),ripples*.4+.38*eye.y);
          float sheen = pow(max(0.,dot(normalize(sun+eye),n)),158.);
          vec3 water = mix(pool,reflection,fresnel) + sheen*vec3(4.2,2.,.8)*(1.-storm*.96);
          for (int i = 0; i < 2; i++) {
            vec4 hull = hulls[i];
            if (hull.w == 0.) continue;
            vec2 d = p.xz - hull.xy;
            d = mat2(cos(hull.z),sin(hull.z),-sin(hull.z),cos(hull.z))*d;
            float nearHull = length(d*vec2(.53,1.26)) + .047*ripples;
            float wake = (1.-smoothstep(1.,1.85,nearHull))*smoothstep(.95,1.1,nearHull);
            float foam = max(0.,sin(nearHull*25.-t*6.+ripples*.9)) * wake;
            water += vec3(.44,.78,.75)*(foam*foam*ripples*hull.w);
          }
          gl_FragColor = vec4(water,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    },
  });
  sea.rotation.x = -PI / 2;
  root.add(sea);

  const shore = sculpt(root);
  for (let j = 0; j < 3; j++) {
    const distance = 32 - j * 7;
    shore.grid(440, 5, (u, v) => {
      const a = u * tau;
      const h = max(.24, 1.38 + sin(8 * a + j) + .49 * cos(17 * a + j * 13) + .12 * sin(45 * a)
        + .23 * seed(440 * u) - 1.95 * max(0, cos(3 * (a - .3))));
      return [[distance * sin(a), v * h * (2.3 - .71 * j) - .22, -distance * cos(a)],
        shade([0x81719c, 0x40596b, 0x174047][j], .4 + .48 * v + .12 * cos(14 * a))];
    });
  }
  for (let i = 0; i < 110; i++) {
    const x = 46 * seed(i) - 23;
    if (x > 1 && x < 8) continue;
    const z = -14 - 2 * seed(i + 90), h = .46 + 2.1 * seed(i - 449);
    const hue = i % 3 === 0 ? 0x163b34 : i % 2 ? 0x31514a : 0x535d40;
    shore.grid(19, 9, (u, v) => {
      const b = seed(i * 19 + u * 31 + v * 66);
      const r = h * (.17 + .19 * b - .1 * (Math.round(19 * u) % 2)) * (1 - u) ** .68;
      return [[x + r * cos(v * tau), h * u - .21 * r, z + r * sin(v * tau)], shade(hue, .54 + .48 * u + .41 * b)];
    });
  }
  for (let i = 0; i < 12; i++) {
    const x = -13.5 + i * 1.55, y = .19 + .58 * seed(i), z = -10 - seed(i * 7);
    const hue = [0xcd6330, 0x7eafa9, 0xe8bb7d, 0xfcf0c3][i % 4];
    shore.board([x, y - .57, z], [1.25, 1.2, .95], hue);
    shore.board([x, y + .21, z], [.58, .58, .94], hue, [0, 0, PI / 4]);
    shore.board([x, y + .245, z + .482], [.14, .16, .022], 0x293e4a);
    for (const side of sides) {
      shore.board([x + .36 * side, y + .22, z], [.96, .08, 1.18], 0x4d4141, [0, 0, -.62 * side]);
      shore.board([x + .31 * side, y - .21, z + .48], [.24, .25, .02], 0x252f38);
      shore.board([x + .31 * side, y - .21, z + .50], [.19, .19, .02], i % 3 ? 0xffcd67 : 0x566371);
      shore.board([x + .31 * side, y - .21, z + .514], [.023, .19, .01], 0x664439);
    }
    shore.board([x + .38, y + .44, z - .14], [.16, .62, .22], 0x83463c);
  }
  const tower = group(root, -6.7, 0, -9);
  const beacon = sculpt(tower);
  for (let i = 0; i < 17; i++) {
    const a = tau * i / 17;
    beacon.oval([.73 * cos(a), -.13, .66 * sin(a)], [.37, .35 + seed(i) * .16, .32], 0x3e4b47, i, 10);
  }
  for (let i = 0; i < 5; i++) beacon.grid(1, 20, (u, v) => {
    const r = .62 - .05 * (i + u);
    return [[r * sin(tau * v), (u + i) * .74, r * cos(tau * v)], shade(i % 2 ? 0xb33d21 : 0xf0d5ac)];
  });
  beacon.tube([[0, 3.68, 0], [0, 3.81, 0]], .65, slate, 20);
  beacon.tube([[0, 3.8, 0], [0, 4.22, 0]], .33, 0xffbd56, 16);
  beacon.tube([[0, 4.2, 0], [0, 4.6, 0]], u => .52 * (1 - u), slate, 20);
  for (let j = 0; j < 4; j++) {
    beacon.board([0, .57 + j * .87, .59 - .059 * j], [.15, .28, .029], slate);
    beacon.board([0, .58 + j * .87, .61 - .059 * j], [.101, .181, .021], 0xebb045);
  }
  for (let j = 0; j < 8; j++) {
    const x = .34 * cos(j * PI / 4), z = .34 * sin(j * PI / 4);
    beacon.tube([[x, 3.8, z], [x, 4.26, z]], .03, slate);
  }
  beacon.finish(false);
  shore.finish(false);
  const gulls = Array.from({ length: 5 }, (_, i) => {
    const bird = group(root);
    const body = sculpt(bird);
    body.oval([0, 0, -.022], [.073, .048, .163], cream, 0, 10);
    body.finish(false);
    const wings = sides.map(s => {
      const wing = sculpt(bird);
      wing.grid(10, 2, (u, v) => [[s * u * .55, .13 * sin(u * PI) + .034 * v, .24 * u * u + .2 * (v - .5) * (1 - u)], shade(u > .8 ? slate : cream)]);
      return wing.finish(false);
    });
    return (t: number) => {
      const a = t * .14 + i * 1.41;
      bird.position.set(8 * sin(a), 2.3 + .6 * sin(a * 2 + i), -9 + 3 * cos(a));
      bird.rotation.y = -PI / 2 + a;
      for (const [side, wing] of wings.entries()) wing.rotation.z = sides[side] * .55 * sin(t * 4.5 + i) * max(0, sin(a * 3));
    };
  });
  return {
    frame(t: number, boats: THREE.Group[], speed: number) {
      sky.uniforms.seconds.value = t;
      const uniforms = (sea.material as THREE.ShaderMaterial).uniforms;
      uniforms.seconds.value = t;
      boats.forEach(({ position, rotation }, i) => uniforms.hulls.value[i].set(position.x, position.z, rotation.y, .29 + speed));
      for (const flap of gulls) flap(t);
    },
    dispose: sea.dispose,
  };
}

function cedar() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 timber;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntimber = position;");
    shader.fragmentShader = "varying vec3 timber;\n" + sunrise + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec2 wood = vec2(timber.x*2.,(timber.z+timber.y)*9.);
      wood.y += .23*sin(wood.x+.8*sin(wood.y*2.)) + .16*noise(wood*1.4);
      diffuseColor.rgb *= .67+.24*noise(wood*vec2(1.6,6.3))+.12*sin(wood.y*39.)+.27*noise(wood*vec2(.4,1.9));
    `);
  };
  return material;
}

function pier(parent: THREE.Group, width: number) {
  const dock = sculpt(parent, cedar());
  const n = 12;
  for (let j = 0; j < n; j++) {
    const z = (j - (n - 1) / 2) * .19;
    dock.board([0, .49 + .005 * seed(j), z], [width + .044 * seed(j), .133, .181], [0xb87845, 0xc98e56, 0xba7950, 0xe1ad70][j % 4]);
    for (const s of sides) dock.oval([s * (width / 2 - .32), .56, z], [.022, .006, .022], slate, 0, 8);
  }
  dock.board([0, .303, 0], [width - .06, .26, 2.18], 0x813e27);
  dock.board([0, .15, 0], [width - .2, .16, 2.01], slate);
  for (const x of sides) for (const z of sides) {
    const a = x * (width / 2 - .06), b = z * 1.12;
    dock.tube([[a, -.64, b], [a, .85, b]], .133, timber, 12);
    dock.oval([a, .845, b], [.136, .012, .139], brass);
    for (let i = 0; i < 3; i++) dock.tube([[a, .63 + .05 * i, b], [a, .675 + .05 * i, b]], .149, 0xf1c588, 12);
  }
  dock.finish();
}

function launch(parent: THREE.Group, heading: number, paint: number, name: string) {
  const hull = group(parent);
  hull.scale.x = heading;
  const slats = sculpt(hull, cedar());
  const line = (u: number, v: number, s: number): Point => {
    const bow = u ** 3.4;
    return [-1.99 + .13 * (1 - v) + (3.78 + .47 * v) * u, -.38 + v * (.97 + .21 * bow + .12 * (1 - u) ** 4),
      s * (1 - .985 * u ** 6 - .29 * (1 - u) ** 3) * (.39 + .63 * sin(v * 1.5))];
  };
  const tints = [0x12232f, 0x1b2b33, paint, paint, paint, cream, paint, timber];
  for (const s of sides) {
    for (const [i, tint] of tints.entries()) slats.grid(38, 3, (u, v) => {
      const p = line(u, (i + v) / 8, s);
      p[2] += .017 * s * sin(PI * v);
      return [p, shade(tint, .65 + .41 * sin(.7 * PI * v))];
    });
    slats.tube(Array.from({ length: 14 }, (_, i) => line(i / 13, 1, s)), .055, 0xf0b56c);
    for (const x of [-1.83, 1.06]) {
      slats.tube([[x, .6, s * .71], [x, .81, s * .71]], .048, slate);
      slats.tube([[x - .09, .81, s * .71], [x + .09, .81, s * .71]], .035, brass);
    }
  }
  slats.grid(7, 12, (u, v) => [line(0, u, 2 * v - 1), shade(paint)]);
  slats.tube(Array.from({ length: 6 }, (_, i) => line(1, i / 5, 0)), .048, timber);
  for (let i = 0; i < 20; i++) slats.board([-1.87 + .202 * i, .51, 0], [.197, .095, line(i / 20, .94, 1)[2] * 1.97], i % 2 ? 0xb87342 : 0xe5a265);
  slats.tube([[-1.74, .53, -.6], [-1.74, 2.58, -.6]], u => .049 - .019 * u, timber, 12);
  slats.oval([-1.74, 2.58, -.6], [.078, .091, .078], brass);
  slats.tube([[-1.74, 2.22, -.6], [-.93, 1.73, -.84], [.13, 1.26, -.91], [1.19, .76, -.69]], .013, cream);
  for (const x of [-1.26, .96]) {
    const z = x < 0 ? .94 : .98;
    slats.tube([[x - .12, .67, z * .95], [x, .65, z + .068], [x, .455, z + .068]], .022, cream);
    slats.oval([x, .27, z + .07], [.093, .255, .093], 0xffefd0, -.09);
    slats.oval([x, .31, z + .07], [.10, .052, .10], 0xc4452a);
  }
  const ring = (u: number, v: number): Point => {
    const r = .227 + .069 * sin(v * tau);
    return [1.54 + r * sin(u * tau), .422 + r * cos(u * tau), .84 + .069 * cos(v * tau) - .41 * r * sin(u * tau)];
  };
  slats.grid(56, 10, (u, v) => [ring(u, v), shade((u * 4) % 1 < .23 ? 0xfff4d1 : 0xe9411c)]);
  slats.finish();
  const label = plaque(parent, [-.09 * heading, .326, 1.045], 1.47, .345);
  label.write(name);
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(.73, .39, 15, 4),
    new THREE.MeshStandardMaterial({ color: paint, side: THREE.DoubleSide, roughness: .82 }));
  pennant.position.set(-1.74, 2.34, -.6);
  hull.add(pennant);
  const p = pennant.geometry.attributes.position;
  return (t: number) => {
    for (let k = 0; k < p.count; k++) {
      const u = (k % 16) / 15, v = Math.floor(k / 16) / 4;
      p.setXYZ(k, -u * .73, (.5 - v) * (.39 - u * .13) - u * .074 + u * .048 * sin(8 * u - t * 6),
        u * (.073 * sin(u * 14 - t * 7 + heading) + .064 * sin(u * 7 - t * 4 + v)));
    }
    p.needsUpdate = true;
    pennant.geometry.computeVertexNormals();
    parent.position.y = .037 * sin(2.16 * t + heading) + .015 * sin(3.9 * t);
    parent.rotation.x = .018 * sin(1.47 * t - heading);
    parent.rotation.z = .021 * sin(1.94 * t - heading);
  };
}

function aquarium(parent: THREE.Group, width: number) {
  const tank = group(parent, 0, .565);
  const frame = sculpt(tank);
  frame.board([0, .045, 0], [width + .07, .086, 1.38], slate);
  const water = new THREE.ShaderMaterial({
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform float seconds;
      ${sunrise}
      void main(){
        float y = point.y+.6;
        vec2 p = vec2(point.x-.26*y,y);
        vec2 q = vec2(p.x*6.+sin(p.y*4.+seconds*.72)*.13,p.y*.82);
        float rays = noise(q+seconds*.21)+.56*noise(q*3.2-seconds*.25);
        float web = sin(p.x*16.+2.7*sin(p.y*12.+seconds))+cos(p.y*26.+sin(p.x*19.+seconds)*2.);
        float ripple = .016*sin(p.x*8.-seconds*2.1)+.009*cos(p.x*17.+seconds*3.6);
        vec3 tone = mix(vec3(.005,.039,.064),vec3(.035,.19,.24),y);
        tone += vec3(.066,.13,.111)*rays*rays*max(.0,y)*max(.0,y);
        tone += vec3(.72,1.,.88)*(smoothstep(1.83,1.98,web)*.062 + .59*smoothstep(1.059,1.068,y+ripple));
        gl_FragColor = vec4(tone,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.16), water);
  wall.position.set(0, .659, -.635);
  tank.add(wall);
  frame.board([0, .094, 0], [width, .028, 1.29], 0xbfa769);
  for (let i = 0; i < width * 12; i++) {
    const x = (seed(i) - .5) * width * .94, z = (seed(i + 327) - .5) * 1.05;
    frame.oval([x, .122, z], [.093, .046, .068], i % 2 ? 0x977150 : 0xeec58c, .28 * sin(i), 8);
    if (i % 7 === 0) {
      const height = .23 + .3 * seed(i);
      for (const s of [-1, 0, 1]) frame.grid(9, 2, (u, v) => [[x + s * .18 * u + .04 * sin(u * 8 + i) + .076 * sin(PI * u) * (v - .5),
        .13 + height * u * (1 - abs(s) * .32), -.46 + v * .023 - .035 * sin(i + u * 5)], shade(v === .5 ? 0x88bc54 : 0x1b6441, .46 + .48 * u)]);
    }
  }
  for (const s of sides) {
    frame.board([0, 1.24, .645 * s], [width + .045, .053, .059], brass);
    frame.board([s * width / 2, 1.24, 0], [.055, .053, 1.33], brass);
    for (const end of sides) frame.board([s * width / 2, .62, .645 * end], [.05, 1.235, .05], brass);
  }
  frame.finish();
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width, 1.08, 1.3), new THREE.MeshStandardMaterial({
    color: 0x46dbc8, roughness: .13, transparent: true, opacity: .071, depthWrite: false,
  }));
  glass.position.y = .655;
  tank.add(glass);
  const bubbles = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: .057, color: 0xd2ffff, transparent: true, opacity: .48 }));
  const p = new THREE.BufferAttribute(new Float32Array(34 * 3), 3);
  bubbles.geometry.setAttribute("position", p);
  bubbles.frustumCulled = false;
  tank.add(bubbles);
  return { tank, rise(t: number) {
    water.uniforms.seconds.value = t;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, (seed(i) - .5) * width * .95 + .047 * sin(i + t * 3), .15 + (seed(i * 8) + t * (.21 + .11 * seed(i))) % 1, .9 * seed(i * 5) - .46);
    }
    p.needsUpdate = true;
  } };
}

function fish(parent: THREE.Group, index: number): Motion {
  const back = 0x1f5b72, belly = index % 2 ? 0x9edddf : 0xffcf89, fin = 0xffa54d;
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, metalness: .27, roughness: .29 });
  const clock = { value: 0 };
  skin.onBeforeCompile = shader => {
    shader.uniforms.seconds = clock;
    shader.vertexShader = "uniform float seconds; varying vec3 point;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      point = position;
      float u = smoothstep(-.16,.62,-position.x);
      transformed.z += sin(seconds + position.x * 6.) * (.008 + .178*u);
      transformed.x += .022*u*sin(seconds*2.+position.x*9.);
    `);
    shader.fragmentShader = "varying vec3 point; uniform float seconds;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 q = point.xy*vec2(37.,45.);
      q.x += .5*mod(floor(q.y),2.);
      vec2 scale = fract(q)-.5;
      float flank = (1.-smoothstep(.17,.26,point.x))*smoothstep(.015,.045,abs(point.z));
      float pattern = 1.-smoothstep(.32,.49,length(scale));
      float glint = smoothstep(.88,1.,sin(4.*floor(q.x)+7.*floor(q.y)+seconds*.24));
      outgoingLight *= 1.+flank*(.28*(pattern-.54)+.19*glint);
      outgoingLight += vec3(.5,.8,.81) * flank * glint * pattern * .21;
      #include <opaque_fragment>
    `);
  };
  const shape = sculpt(parent, skin);
  const depth = .137;
  shape.grid(56, 30, (u, v) => {
    const h = cos(tau * v), swell = (.18 + .83 * sin(PI * u ** 1.32)) * (1 - smoothstep(u, .86, 1));
    const x = -.38 + .9 * u;
    const tint = shade(0xffefbd).lerp(shade(belly), smoothstep(h, -.87, .1)).lerp(shade(back), smoothstep(h, .16, .91));
    const band = 1 - smoothstep(abs(h - .063), .03, .22);
    tint.lerp(shade(0x0e2b2d), .81 * band * (1 - smoothstep(u, .59, .77)));
    return [[x, depth * swell * h + .018 * sin(PI * u), .1 * swell * sin(v * tau)], tint];
  });
  for (const s of sides) {
    shape.oval([.355, .05, s * .077], [.048, .048, .018], 0x241f1c);
    shape.oval([.355, .05, s * .089], [.039, .039, .015], 0xffbc47);
    shape.oval([.361, .049, s * .097], [.027, .027, .014], 0x0b161a);
    shape.oval([.369, .063, s * .11], [.008, .008, .005], 0xffffff, 0, 8);
    shape.tube([[.425, .014, s * .052], [.453, .008, s * .037], [.501, .015, 0]], u => .004 * sin(PI * u), 0x462925);
    shape.tube([[.282, .097, s * .081], [.238, .024, .101 * s], [.274, -.082, s * .074]], u => .008 * sin(PI * u), 0x5e402d);
    shape.grid(5, 16, (u, v) => [[-.341 - u * (.111 + .141 * v), s * (.043 + .114 * u) * v, .018 * sin(PI * v)],
      shade(fin, .73 + .24 * cos(v * 16 * PI))]);
    for (const x of [.201, -.025, -.169]) shape.grid(6, 8, (u, v) => [
      [x - u * (.078 + .097 * v), -.031 - u * (.115 - .052 * v), s * ((x > 0 ? .081 : .013) + .051 * u + .009 * sin(v * 6))],
      shade(fin, .8 + .16 * cos(v * 8 * PI)),
    ]);
  }
  shape.grid(5, 24, (u, v) => [[.204 - .385 * v - .069 * u, (depth * .54 + u * (.176 + .019 * cos(v * 24 * PI))) * (.53 + .51 * sin(PI * (v + .16))), 0],
    shade(fin, .76 + .3 * cos(v * 24 * PI))]);
  shape.finish();
  const turn = index % 2 ? PI : 0;
  return t => {
    const bank = sin(t * .92 + index);
    clock.value = t * (6.2 + seed(index) * 3) + 1.24 * sin(t * 2.7);
    parent.rotation.set(.085 * sin(1.8 * t), turn + .51 * bank + .28 * sin(t * 2.21), .079 * sin(2.1 * t), "YXZ");
    parent.position.set(.087 * sin(t), .57 + .097 * sin(1.41 * t + .53), .23 * cos(t * .92 + index));
  };
}

function hare(parent: THREE.Group, index: number): Motion {
  const sand = [0xc98650, 0xcfaa7b, 0x93705f, 0xad7b4d][index % 4];
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide });
  fur.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 coat;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ncoat = position;");
    shader.fragmentShader = "varying vec3 coat;\n" + sunrise + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 hairs = vec2(coat.x*66.+coat.z*24., (coat.y-coat.x*.57)*228.);
      outgoingLight *= .62+.53*noise(hairs)+.23*noise(hairs*1.86);
      float rim = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight += (.29+diffuseColor.rgb)*vec3(1.,.65,.34)*rim;
      #include <opaque_fragment>
    `);
  };
  const body = sculpt(parent, fur);
  body.oval([-.13, .324, 0], [.357, .284, .243], sand, -.064, 32);
  body.oval([.105, .4, 0], [.238, .296, .201], sand, -.44, 30);
  body.oval([.206, .368, 0], [.134, .232, .158], 0xffdda2, -.12, 22);
  body.oval([-.418, .258, 0], [.111, .119, .107], 0xffefd9);
  for (const s of sides) {
    body.oval([-.186, .23, s * .139], [.225, .217, .145], sand, -.26, 24);
    body.oval([-.051, .057, s * .166], [.206, .055, .081], 0xd6aa7d);
    body.oval([.19, .171, s * .102], [.066, .18, .069], sand, .216);
    body.oval([.243, .043, s * .121], [.106, .048, .059], 0xffddb5);
  }
  const chest = body.finish();
  const pivot = group(parent, .187, .59);
  const face = sculpt(pivot, fur);
  face.oval([.067, .079, 0], [.226, .193, .177], sand, -.18, 32);
  face.oval([.197, .021, 0], [.138, .115, .128], sand, -.28, 26);
  for (const s of sides) {
    face.oval([.245, -.013, s * .061], [.089, .067, .08], 0xffe5bf, -.23, 22);
    face.oval([.185, .151, s * .141], [.086, .035, .025], 0xf0be86, -.32);
    for (let k = 0; k < 5; k++) face.tube([[.25, .012, .093 * s], [.348, .015 + .009 * k, .182 * s],
      [.428 - .04 * k, -.026 + k * .027, .292 * s]], u => .0025 * (1 - u), 0xffe1c1, 4);
  }
  face.finish();
  const ears = sides.map(s => {
    const ear = group(pivot, -.024, .205, s * .078);
    const skin = sculpt(ear, fur);
    skin.grid(24, 20, (u, v) => {
      const taper = (.23 + .87 * sin(PI * u ** 1.31)) * (1 - smoothstep(u, .92, 1));
      const rim = cos(v * tau), shell = sin(v * tau);
      const inner = s * shell > .53 && u > .15 && u < .93;
      const hue = u > .879 && !inner ? 0x5b473e : inner ? 0xd8816b : sand;
      return [[rim * taper * .082 - .145 * u, .53 * u, s * .085 * u + .05 * shell * taper * (inner ? .54 : 1)],
        shade(hue, 1.12 - .31 * abs(rim))];
    });
    skin.finish();
    return ear;
  });
  const eyes = group(pivot, .164, .111);
  const eye = sculpt(eyes);
  for (const s of sides) {
    eye.oval([0, 0, s * .154], [.042, .045, .032], 0x47322a);
    eye.oval([.012, .002, s * .166], [.032, .035, .025], 0x100f13);
    eye.oval([.023, .016, s * .188], [.009, .009, .007], 0xfffaf0, 0, 10);
  }
  eye.finish();
  const nose = sculpt(pivot, fur);
  nose.oval([.323, .034, 0], [.026, .023, .036], 0x8c463b);
  const twitch = nose.finish();
  return t => {
    const nibble = Math.pow(max(0, cos(t * .72)), 8);
    chest.scale.y = 1 + .018 * sin(3.5 * t);
    pivot.rotation.z = -.48 * nibble + .043 * cos(t * 2.5);
    pivot.rotation.y = -.38 + .48 * sin(t * 1.05 + 2 * nibble);
    twitch.position.y = .005 * sin(t * 17);
    eyes.scale.y = 1 - .98 * Math.pow(max(0, cos(t * 2.12)), 195);
    for (let i = 0; i < 2; i++) {
      ears[i].rotation.z = .14 + i * .27 + .18 * sin(t * 1.8 + i) - .41 * Math.pow(max(0, cos(t * 2.27 + i)), 18);
      ears[i].rotation.x = sides[i] * (.18 + .07 * cos(t * 2.7));
    }
  };
}

const aquatic = (species: string) => ["Fish", "Crab", "Flea", "Shrimp", "Seaweed", "Yeast"].includes(species);

function clover(parent: THREE.Group) {
  const flower = sculpt(parent);
  for (let i = 0; i < 4; i++) {
    const h = i === 0 ? .73 : .23 + .19 * seed(i), a = i * 2.22;
    const x = i ? .245 * cos(a) : 0, z = i ? .245 * sin(a) : 0;
    flower.tube([[0, 0, 0], [x * .3 - .048, h * .4, z * .41], [x, h, z]], .018, 0x3c731e);
    if (!i) {
      for (let j = 0; j < 75; j++) {
        const theta = j * 2.4, tilt = j / 75 * 2.1, r = .122 * sin(tilt);
        flower.oval([r * cos(theta), h + .124 * cos(tilt), r * sin(theta)], [.027, .062, .029],
          [0xffb0ba, 0xffbac6, 0xe575a2, 0xfbd5d4][j % 4], -.6 * cos(theta), 8);
      }
    } else for (let j = 0; j < 3; j++) {
      const d = j * tau / 3 + i;
      flower.grid(8, 8, (u, v) => {
        const length = u * .252, width = (v - .5) * .215 * sin(PI * u ** 1.66);
        return [[x + length * cos(d) + width * sin(d), h + .06 * sin(PI * u) + abs(width) * .32, z + length * sin(d) - width * cos(d)],
          shade(abs(u + abs(v - .5) * .37 - .69) < .076 ? 0xa2b65e : 0x438731, .81 + .37 * v)];
      });
    }
  }
  flower.finish();
}

function pollinator(parent: THREE.Group, species: string): Motion {
  const bee = species === "Bee", ant = species === "Ant";
  const mite = species === "Mite", spider = species === "Spider" || mite;
  const wings = !(spider || ant);
  const hue = bee ? 0xf2a327 : species === "Hornet" ? 0xf77721 : species === "Wasp" ? 0xffce2b : ant ? 0x87351f : mite ? 0xc93519 : 0x695349;
  const p = sculpt(parent);
  const r = spider ? .179 : bee ? .159 : .122;
  p.grid(40, 20, (u, v) => {
    const a = tau * v, width = r * sin(PI * u) ** .66;
    const stripe = !spider && !ant && cos(u * 23) < -.18;
    return [[-.448 + .454 * u, .063 * sin(PI * u) + cos(a) * width, sin(a) * width], shade(stripe ? 0x382020 : hue, .82 + .23 * cos(a))];
  });
  p.oval([.087, .075, 0], [.147, r * 1.07, .126], bee ? 0x996127 : mite ? hue : 0x35241b, 0, 22);
  if (bee) for (let i = 0; i < 510; i++) {
    const y = seed(i) * 2 - 1, a = tau * seed(i + 147);
    const x = cos(a) * Math.sqrt(1 - y * y), z = sin(a) * Math.sqrt(1 - y * y);
    const fuzz: Point = [.087 + .139 * x, .075 + .164 * y, .12 * z];
    p.grid(2, 1, (u, v) => [[fuzz[0] + u * (.027 * x - .012) + (v - .5) * .009, fuzz[1] + u * .03 * y, fuzz[2] + u * .031 * z],
      shade(i % 3 ? 0xffc563 : 0x763b17, .61 + .46 * u)]);
  }
  p.oval([.276, .058, 0], [.114, .108, .122], bee ? 0x442917 : hue, -.22, 18);
  const steps: THREE.Group[] = [];
  for (const s of sides) {
    p.oval([.316, .079, s * .087], [.063, .081, .047], 0x10161a, -.32);
    p.oval([.348, .115, s * .123], [.012, .011, .009], 0xdee9cb);
    if (!spider) p.tube([[.335, .138, .057 * s], [.365, .265, .09 * s], [.485, .298, .16 * s]], .008, ink);
    if (spider && !mite) for (let j = 0; j < 5; j++) {
      p.oval([-.34 + .052 * j, .146, .138 * s], [.019, .035, .022], 0xd1af85, -.5, 8);
    }
    const legs = spider ? 4 : 3;
    for (let i = 0; i < legs; i++) {
      const x = .064 * (i - 1.4), a = (mite ? .15 : .204) * (i - 1.21);
      const joint = group(parent, x + .065, .023, .055 * s);
      const leg = sculpt(joint);
      leg.tube([[0, 0, 0], [a, wings ? -.093 : .17, .137 * s],
        [a * 1.46, -.167, .21 * s], [a * 1.5 - .043, -.204, .244 * s]], u => .018 * (1 - u * .64), mite ? 0xb95123 : ink);
      leg.finish();
      steps.push(joint);
    }
    if (bee) p.oval([-.16, -.065, s * .162], [.039, .066, .034], 0xffb71c);
  }
  p.finish();
  const joints = wings ? sides.map(s => {
    const joint = group(parent, .08, .16);
    const membrane = sculpt(joint, new THREE.MeshPhysicalMaterial({
      side: THREE.DoubleSide, vertexColors: true, transparent: true, opacity: .61,
      metalness: .13, roughness: .31, depthWrite: false,
    }));
    const point = (u: number, v: number): Point => [
      -.21 * u + .275 * (v - .5) * sin(PI * u) ** .66, .061 * sin(u * PI), s * .55 * u,
    ];
    membrane.grid(12, 10, (u, v) => [point(u, v), shade(v > .91 ? 0x704931 : 0xe9e8e1)]);
    for (let i = 0; i < 4; i++) membrane.tube([point(0, 0), point(.5, i / 3), point(.9, i / 3)], .005, 0xa07a43, 4);
    membrane.finish(false);
    return joint;
  }) : [];
  return t => {
    const hover = smoothstep(sin(.86 * t), -.85, .25);
    const stride = sin(1.21 * t);
    parent.position.set((wings ? .18 : .136) * cos(t * 1.21), .185 + (wings ? .735 + .32 * hover + .04 * sin(9 * t) : .009 * sin(4 * t)), .127 * sin(t * 1.12));
    parent.rotation.set(.047 * cos(5 * t), .48 * sin(1.34 * t), wings ? -.23 - .36 * (1 - hover) + .052 * sin(t * 7) : .018 * sin(4 * t));
    for (let i = 0; i < steps.length; i++) {
      const s = i < steps.length / 2 ? -1 : 1;
      const beat = t * 13.3 + i * PI * .94 + s;
      steps[i].rotation.y = s * .26 * sin(beat) * stride;
      steps[i].rotation.x = wings ? .33 * s * cos(beat) : -.21 * s * max(0, cos(beat)) * abs(stride);
    }
    for (const [i, hinge] of joints.entries()) hinge.rotation.x = sides[i] * (.78 * cos(52 * t) - .48);
  };
}

function animal(parent: THREE.Group, species: string, index: number): Motion {
  if (species === "Fish") return fish(parent, index);
  if (species === "Hare") return hare(parent, index);
  if (species === "Clover") {
    clover(parent);
    return t => { parent.rotation.z = .066 * sin(t * 2.4); };
  }
  const shape = sculpt(parent);
  if (species === "Cat") {
    const fur = index % 2 ? 0x57545a : 0xd98a3d, light = 0xf6e3c6;
    const head = group(parent, .33, .52), face = sculpt(head), tail = group(parent, -.36, .34), brush = sculpt(tail);
    shape.oval([-.04, .3, 0], [.35, .2, .18], fur, .06, 26);
    shape.oval([.1, .25, 0], [.18, .15, .15], light, .06, 20);
    for (const x of [.2, -.25]) for (const s of sides)
      shape.tube([[x, .25, .1 * s], [x + .02, .09, .11 * s], [x + .08, .03, .11 * s]], u => .062 - .016 * u, x > 0 ? light : fur);
    face.oval([0, 0, 0], [.185, .17, .18], fur, 0, 26);
    face.oval([.12, -.055, 0], [.085, .065, .095], light);
    face.oval([.2, -.022, 0], [.02, .016, .022], 0xd9707a);
    for (const s of sides) {
      face.tube([[-.02, .1, .1 * s], [-.01, .28, .135 * s]], u => .078 * (1 - u), fur, 9);
      face.oval([.146, .042, .085 * s], [.032, .043, .034], 0xb9d34a);
      face.oval([.17, .042, .093 * s], [.013, .036, .012], ink);
      for (const y of [-.03, -.055, -.08]) face.tube([[.17, y, .06 * s], [.2, y * 1.3, .25 * s]], .004, light, 4);
    }
    brush.tube([[0, 0, 0], [-.15, .08, 0], [-.21, .3, 0], [-.11, .47, 0]], .042, fur, 10);
    shape.finish(); face.finish(); brush.finish();
    return t => { head.rotation.y = -.35 + .5 * Math.tanh(3 * sin(t * .7)); tail.rotation.x = .34 * sin(t * 1.9); };
  }
  if (species === "Gull" || species === "Bird") {
    const white = 0xf7f3ea, head = group(parent, .27, .69), face = sculpt(head);
    shape.oval([0, .43, 0], [.35, .19, .18], white, .16, 26);
    shape.oval([.2, .57, 0], [.11, .17, .1], white, -.35, 18);
    face.oval([0, 0, 0], [.13, .12, .115], white, 0, 22);
    face.tube([[.1, 0, 0], [.21, -.005, 0], [.28, -.04, 0]], u => .036 * (1 - .8 * u), 0xf0b429, 9);
    for (const s of sides) {
      shape.oval([-.07, .47, .14 * s], [.34, .12, .06], 0x8c9aa5, .12, 20);
      shape.oval([-.39, .43, .07 * s], [.14, .034, .03], ink, .12, 10);
      shape.tube([[.03, .29, .07 * s], [.03, .04, .07 * s], [.13, .025, .09 * s]], .016, brass);
      face.oval([.07, .03, .09 * s], [.02, .022, .016], ink);
    }
    shape.finish(); face.finish();
    return t => { head.rotation.y = -.3 + .6 * Math.tanh(3 * sin(t * .8)); head.rotation.z = -.5 * max(0, sin(t * 1.3)) ** 8; };
  }
  if (species === "Crab") {
    const red = 0xd2492a;
    shape.oval([0, .2, 0], [.24, .12, .3], red, 0, 28);
    shape.oval([.04, .16, 0], [.2, .08, .25], 0xf2b48a, 0, 20);
    for (const s of sides) {
      for (let i = 0; i < 4; i++) {
        const x = -.16 + .1 * i;
        shape.tube([[x, .18, .24 * s], [x - .02, .3, .43 * s], [x - .05, .03, .55 * s]], u => .027 * (1 - .6 * u), 0xb63c22);
      }
      shape.tube([[.17, .2, .19 * s], [.34, .25, .33 * s], [.43, .28, .23 * s]], .035, red);
      for (const h of sides) shape.oval([.51, .29 + .04 * h, .18 * s], [.11, .034, .05], 0xe8663c, .32 * h, 14);
      shape.tube([[.2, .28, .07 * s], [.25, .39, .08 * s]], .013, 0xb63c22);
      shape.oval([.255, .405, .08 * s], [.032, .034, .032], ink);
    }
    shape.finish();
    return t => { parent.position.set(0, .02 * abs(sin(t * 9)), .13 * sin(t * 1.1)); };
  }
  if (species === "Snail") {
    const skin = 0xd0ae78;
    shape.tube([[-.36, .04, 0], [-.05, .06, 0], [.2, .07, 0], [.33, .22, 0]], u => .045 + .04 * sin(PI * u), skin, 12);
    shape.tube(Array.from({ length: 24 }, (_, i): Point => {
      const a = i * .52 - .6, r = .23 * (1 - i / 27);
      return [-.07 + r * cos(a), .31 + r * sin(a), 0];
    }), u => .105 * (1 - .75 * u), 0x9a5a30, 12);
    for (const s of sides) {
      shape.tube([[.33, .24, .03 * s], [.39, .38, .06 * s]], .011, skin);
      shape.oval([.392, .393, .062 * s], [.021, .021, .021], ink);
    }
    shape.finish();
    return t => { parent.position.x = .06 * sin(t * .5); parent.scale.x = 1 + .05 * sin(t * 1.7); };
  }
  if (species === "Owl" || species === "Kite") {
    const owl = species === "Owl";
    const head = group(parent, owl ? .014 : .116, .814);
    const face = sculpt(head);
    shape.oval([0, .488, 0], [.275, .409, .24], owl ? 0x825938 : 0xa95628, -.26, 28);
    shape.oval([.161, .48, 0], [.139, .334, .191], owl ? 0xffecc5 : 0xdb8b4b, -.25, 24);
    face.oval([0, .056, 0], [.279, .267, .287], owl ? 0x574433 : 0xaaa89b, 0, 30);
    face.tube([[.23, .063, 0], [.369, .029, 0], [.345, -.09, 0]], u => .066 * (1 - u), owl ? 0x6b4021 : 0xe3a233);
    if (!owl) {
      face.tube([[.366, .028, 0], [.398, -.024, 0], [.344, -.097, 0]], u => .046 * (1 - u), 0x201d19);
      head.scale.set(.837, .711, .709);
    }
    for (const s of sides) {
      if (owl) {
        face.oval([.201, .075, .123 * s], [.084, .158, .146], 0xfce1b4, -.11, 24);
        face.oval([.261, .075, .124 * s], [.033, .097, .087], 0x49301f);
        face.oval([.283, .082, .137 * s], [.029, .068, .067], brass);
        face.oval([.294, .08, .145 * s], [.027, .049, .044], 0x0f1115);
        face.oval([.317, .103, .154 * s], [.009, .012, .013], 0xfffadd);
        for (let j = 0; j < 8; j++) face.oval([.056 + .009 * j, .262, (.151 + .009 * j) * s],
          [.015, .102 - .005 * j, .038], j % 2 ? 0x755337 : 0x583f2e, .41, 10);
      } else {
        face.oval([.084, .111, .246 * s], [.134, .069, .048], 0x392d21, -.29, 20);
        face.oval([.139, .093, .268 * s], [.056, .052, .028], 0xe8c86a);
        face.oval([.15, .096, .284 * s], [.03, .03, .018], 0x151618);
        face.oval([.168, .109, .296 * s], [.009, .009, .007], 0xffffff);
        shape.oval([-.425, .163, s * .096], [.062, .288, .046], 0x433025, -.996, 14);
      }
      shape.tube([[0, .26, .112 * s], [.014, .023, .128 * s], [.108, .016, .128 * s]], .024, brass);
      for (let j = 0; j < 12; j++) {
        shape.oval([-.29 + .037 * j, .333 + .026 * j, .203 * s],
          [.061, .232 - .008 * j, .05], [0x533422, 0x63442e, 0x976847][j % 3], -.64, 12);
        for (let i = 0; i < 5; i++) {
          const x = -.191 + .029 * j - .019 * i, y = .595 + .13 * sin(j * .277) - .055 * i;
          shape.oval([x, y, (.246 + .014 * cos(j)) * s], [.024, .051, .013], (j + i) % 3 ? 0x785035 : 0xab8555, -.52, 8);
        }
      }
      for (let i = 0; i < 38; i++) {
        const t = i / 38 * PI, u = seed(i + 324) * PI * .43;
        shape.oval([.161 + .136 * sin(t) * cos(u) - .083 * cos(t), .48 + .331 * cos(t), .191 * s * sin(t) * sin(u)],
          [.009, .021, .009], 0x653820, -.18, 6);
      }
    }
    shape.finish(); face.finish();
    return t => { head.rotation.y = -.72 + (owl ? .84 : .53) * Math.tanh(3.4 * sin(.97 * t)); head.rotation.z = .11 * sin(t * .72); };
  }
  if (species === "Snake") {
    const body = Array.from({ length: 30 }, (_, i): Point => {
      const t = i / 29, angle = t * tau * 2;
      return [.39 * cos(angle), .084 + .02 * t + .42 * t ** 4, .27 * sin(angle)];
    });
    shape.tube(body, t => (.12 - .042 * t) * min(1, t * 6), 0x586638, 12);
    shape.oval([.41, .54, 0], [.14, .086, .093], 0x807738);
    for (const s of sides) shape.oval([.452, .574, s * .077], [.022, .019, .015], ink);
    shape.finish();
    const tongue = sculpt(parent);
    for (const s of sides) tongue.tube([[.517, .523, 0], [.579, .522, 0], [.648, .505, s * .02]], .005, 0xc23128);
    const tip = tongue.finish();
    return t => { tip.visible = sin(3 * t) > .66; tip.position.y = .009 * cos(31 * t); parent.rotation.y = .45 * cos(t * .75); };
  }
  if (species === "Frog") {
    shape.oval([0, .189, 0], [.311, .189, .251], 0x5b902b, .21, 28);
    shape.oval([.192, .271, 0], [.226, .167, .236], 0x88ac3e, .03, 22);
    shape.oval([.246, .173, 0], [.155, .115, .192], cream);
    for (const s of sides) {
      shape.oval([-.134, .133, s * .212], [.241, .137, .119], 0x4f7d27, .41);
      shape.tube([[.175, .19, .149 * s], [.104, .069, .233 * s], [.256, .018, .263 * s]], .034, 0x909330);
      shape.oval([.23, .395, .153 * s], [.093, .086, .077], 0x8d9b36);
      shape.oval([.263, .407, .182 * s], [.061, .066, .057], 0xf5b349);
      shape.oval([.298, .408, .21 * s], [.043, .019, .03], ink);
      shape.tube([[.405, .243, .025 * s], [.344, .214, .14 * s], [.176, .202, .227 * s]], .009, 0x51411e);
      for (let i = 0; i < 24; i++) {
        const x = .38 * seed(i + 414) - .31, z = seed(i + 367) * .159;
        const y = .19 + .19 * Math.sqrt(max(0, 1 - x * x / .11 - z * z / .068)) + .23 * x;
        shape.oval([x, y, s * z], [.03, .017, .022], 0x345023, .17, 8);
      }
      for (let j = 0; j < 3; j++) shape.tube([[.24, .024, .251 * s], [.335, .009, (.18 + .076 * j) * s]], .014, 0xa3a544);
    }
    shape.finish();
    return t => {
      const jump = max(0, -cos(t * 1.66)) ** 4;
      parent.position.set(.114 * cos(t * .83), .23 * jump, .033 * sin(t * 2));
      parent.rotation.y = -.41 + .42 * Math.tanh(3 * sin(t * 1.08));
      parent.scale.y = 1 + .061 * sin(3 * t) - .22 * max(0, sin(t * 1.66)) ** 8;
    };
  }
  if (species === "Seaweed" || species === "Yeast") {
    for (let i = 0; i < 37; i++) shape.oval([.34 * sin(i * 4), .33 * cos(i * 3.2), .28 * sin(i * .91)],
      [.078, .112, .071], species === "Seaweed" ? 0x6f9a2c : 0xf1cc87, i, 12);
    shape.finish();
    return t => { parent.position.y = .53 + .045 * sin(t); parent.rotation.y = t * .21; };
  }
  if (species === "Flea" || species === "Shrimp") {
    const shell = sculpt(parent, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, opacity: .36, vertexColors: true }));
    shell.oval([0, .041, 0], [.273, .357, .219], 0xf6e2b5, -.4, 20);
    shell.finish(false);
    shape.oval([.165, .254, 0], [.129, .143, .091], 0xe79c42);
    shape.oval([.209, .31, .057], [.049, .052, .041], ink);
    shape.tube([[-.244, -.431, 0], [-.13, -.15, 0], [-.145, .209, 0], [.122, .25, 0]], t => .011 + .046 * t, 0xa9572c);
    for (const s of sides) for (let i = 0; i < 6; i++) {
      const y = .168 - .06 * i;
      shape.tube([[0, y, 0], [.07, y - .041, .041 * s], [.16, y - .092, .057 * s]], .022, 0xf3c578);
      shape.tube([[.147, .284, .085 * s], [.2, .39, .216 * s], [.25 - .084 * i, .48, .35 * s]], .007, 0xe2b881);
    }
    shape.finish();
    return t => { parent.position.y = .542 + .082 * sin(t * 3.12); parent.rotation.z = .26 * sin(t * 3.12); };
  }
  return pollinator(parent, species);
}

const value = (e: Entity | undefined, key: string) => e?.props[key] ? valueText(e.props[key]) : "";
const tag = (e?: Entity) => value(e, "tag");
const speciesOf = (r: RecordRow) => String(r.values?.species ?? r.values?.groupTag);
const passengerId = (r: RecordRow) => r.source + "/" + r.key + "/" + speciesOf(r);

function meals(records: RecordRow[], start: string, food: string) {
  const paths = new Map<string, RecordRow[]>([[start, []]]);
  for (const [here, path] of paths) {
    if (here === food) return path;
    if (path.length === 8) continue;
    for (const row of records) if (row.source === "MealRow" && row.values?.hunter === here) {
      const next = String(row.values.food);
      if (!paths.has(next)) paths.set(next, [...path, row]);
    }
  }
  return [];
}

function specimen(stage: Stage, row: RecordRow, ordinal: number, width: number, boarding: boolean) {
  const species = speciesOf(row);
  const root = group(stage.root);
  const holder = group(root);
  const body = group(holder);
  const motion = animal(body, species, ordinal);
  const marker = plaque(root, [0, .191, 1.084], width, .28);
  const trolley = group(root);
  if (boarding && !aquatic(species)) {
    const base = sculpt(trolley);
    base.board([0, .057, 0], [.62, .068, .59], 0xb76933);
    for (const x of sides) for (const z of sides) {
      base.tube([[x * .188, .033, z * .247], [x * .188, .033, z * .302]], .057, ink, 12);
      base.tube([[x * .188, .033, z * .302], [x * .188, .033, z * .309]], .022, brass, 12);
    }
    base.finish();
  }
  trolley.visible = false;
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const item = {
    row, root, marker, trolley, from, to, holder, body, motion, start: -1, target: 0, id: "", graph: "", link: "", yaw: 0, scale: 1,
    phase: seed(ordinal + 267) * tau,
  };
  stage.pick(marker.mesh, () => stage.record(item.row.source, item.row.key));
  stage.pick(body, () => item.id ? stage.choose(item.id, item.graph) : stage.record(item.row.source, item.row.key));
  return item;
}

function lantern(parent: THREE.Group, x: number, y: number, z: number) {
  const post = group(parent, x, y, z);
  const housing = sculpt(post);
  housing.tube([[0, -.72, 0], [0, -.12, 0]], .043, slate);
  housing.tube([[0, -.172, 0], [0, -.12, 0]], .146, brass, 16);
  housing.tube([[0, .13, 0], [0, .26, 0]], t => .16 - t * .14, slate, 16);
  for (const i of sides) housing.tube([[.097 * i, -.14, .064], [.097 * i, .15, .064]], .011, slate);
  housing.finish();
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.106, .106, .26, 20), new THREE.MeshStandardMaterial({ color: 0x3f4840 }));
  const light = new THREE.PointLight(0xff6113, 0, 2.95);
  post.add(lens, light);
  return { post, set(on: boolean, t: number) {
    const intensity = on ? .71 + .28 * sin(t * 5.5) : 0;
    light.intensity = 2.16 * intensity;
    lens.material.emissive.set(0xff3805).multiplyScalar(intensity * 4.1);
  } };
}

export function harbor(stage: Stage, first: Moment): Exhibit {
  const { view, root, pick, choose } = stage;
  const { number: n, example } = first;
  const boarding = n === 6, census = n === 7, ships = n === 8, warnings = n === 15;
  const simulation = harborLight(stage, warnings);
  const deck = [group(root), group(root)];
  const boats: Motion[] = [];
  const half = ships ? 2.57 : 2.1;
  const overview = () => {
    if (ships) view([.16, 2.41, 10.08], [0, .97, 0], 35);
    else if (census) view([-.53, 2.39, 7.51], [0, 1.34, 0], 36);
    else if (warnings) view([.04, 2.5, 8.85], [0, 1.25, 0], 35);
    else view([1.32, 2.7, 8.99], [0, 1.1, 0], 35);
  };
  overview();
  if (census) pier(deck[0], 6.74);
  else for (const [i, dock] of deck.entries()) {
    dock.position.x = half * sides[i];
    if (!ships && (i === 0 || warnings)) pier(dock, 3.84);
    else boats.push(launch(dock, ships ? -sides[i] : -1, i ? 0x126370 : 0xcd492a, ships ? i ? "South" : "North" : "On board"));
  }
  const hulls = ships ? deck : boarding ? [deck[1]] : [];
  const channel = boarding ? aquarium(root, 1.21) : null;
  const gates = boarding ? sides.map(s => {
    const sluice = group(root, .61 * s, .736);
    const bars = sculpt(sluice);
    for (let j = -3; j <= 3; j++) bars.board([0, .47, .18 * j], [.041, .96, .04], brass);
    bars.board([0, .94, 0], [.102, .072, 1.25], slate);
    bars.board([0, .08, 0], [.071, .044, 1.25], brass);
    bars.finish();
    return sluice;
  }) : [];
  const tanks = ships ? [] : deck.slice(0, census ? 1 : 2).map(d => aquarium(d, census ? 5.61 : 3.02));
  const beds = ships ? [] : deck.slice(0, census ? 1 : 2).map(d => {
    const flowers = group(d, 0, .573, -.27);
    const count = census ? 9 : 5;
    const trough = sculpt(flowers, cedar());
    trough.board([0, .066, 0], [count * .55, .173, .84], timber);
    trough.board([0, .155, 0], [count * .55 - .09, .034, .74], 0x493427);
    trough.finish();
    for (let j = 0; j < count; j++) {
      const plant = group(flowers, (j - (count - 1) / 2) * .54, .15, .24 * cos(j * 2.7));
      plant.scale.setScalar(.61 + .38 * seed(j + 52));
      clover(plant);
    }
    return flowers;
  });
  let focus = ships ? "Hare" : example ? "Fish" : census ? "Bee" : warnings ? "Hornet" : "Gull";
  let food = "Bee", moment = first, elapsed = 0, closer = false, tracked = "", focusIndex = -1;
  let landing = -8, recounted = -8, priorTotal = -1;
  let path: RecordRow[] = [];
  const animals = new Map<string, ReturnType<typeof specimen>>();
  const headings = deck.map(d => plaque(d, [0, .31, 1.154], 2.79, .46));
  headings[1].mesh.visible = warnings;
  const rope = sculpt(root, cedar());
  if (boarding) {
    for (let i = -4; i <= 4; i++) rope.board([.14 * i, .536, 0], [.135, .06, 1.22], i % 2 ? timber : brass);
    rope.tube([[-.57, .8, -.58], [0, .74, -.58], [.57, .8, -.58]], .023, cream);
  }
  const rack = group(deck[0], 0, 2.65, -.81);
  const register = plaque(rack, [0, .061, .11], 3.27, .49);
  const beads: THREE.Mesh[] = [];
  if (census) {
    for (const s of sides) {
      rope.tube([[s * 2.69, .48, -.81], [s * 2.69, 2.97, -.81]], .065, timber);
      rope.oval([s * 2.69, 2.99, -.81], [.105, .118, .105], brass);
    }
    rope.board([0, 2.71, -.81], [5.51, .17, .16], timber);
    rope.tube([[-2.72, 2.30, -.81], [2.72, 2.30, -.81]], .023, brass);
    for (let i = 0; i < 24; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(.097, 16, 12), new THREE.MeshStandardMaterial({ color: i % 5 === 4 ? brass : 0xd1472e }));
      bead.position.set(-2.49 + i * .218, -.35, 0);
      rack.add(bead);
      beads.push(bead);
    }
  } else rack.visible = false;
  const hanging = (u: number): Point => [2.19 - u * 4.38, 2.94 - .34 * sin(u * PI), -.84];
  if (warnings) rope.tube(Array.from({ length: 17 }, (_, i) => hanging(i / 16)), .014, cream);
  if (!ships) rope.finish();
  const lamps = warnings ? deck.map((d, i) => {
    const pole = group(d, .09 * sides[i], 0, -.84);
    const mast = sculpt(pole);
    mast.tube([[0, .53, 0], [0, 2.98, 0]], .059, timber);
    mast.finish();
    return lantern(pole, 0, 3.06, 0);
  }) : [];
  const vet = group(root, 0, .82);
  vet.visible = ships;
  const vetLabel = plaque(vet, [0, .32, 1.09], 2.04, .36);
  const ticket = plaque(vet, [0, -.058, 1.095], 2.28, .37);
  const stand = sculpt(vet, cedar());
  stand.board([0, -.44, .9], [2.47, .21, .65], timber);
  for (const s of sides) stand.tube([[s * .826, -1.04, .98], [s * .826, .41, .98]], .07, slate);
  stand.finish();
  const matches = ships ? [0, 1, 2].map(i => {
    const cord = sculpt(root);
    const high = 2.05 + i * .23;
    cord.tube([[-1, .92, 1.09], [-.92, 1.52, .99], [0, high, .94], [.92, 1.52, .99], [1, .92, 1.09]], .013, brass);
    const link = { line: cord.finish(), left: "", right: "" };
    pick(link.line, () => {
      const id = animals.get(link.left)?.id;
      if (id) choose(id, "passengers");
    });
    return link;
  }) : [];
  const bulbs = warnings ? Array.from({ length: 8 }, (_, i) => {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.086, 14, 9), new THREE.MeshStandardMaterial({ color: 0xd88b36 }));
    root.add(lens);
    pick(lens, () => {
      const meal = path[path.length - i - 1];
      if (meal) stage.record(meal.source, meal.key);
    });
    return lens;
  }) : [];
  const linkSign = plaque(root, [0, 3.03, -.795], 2.39, .412);
  linkSign.mesh.visible = false;
  const graph = (name: string) => moment.graphs.find(g => g.id === name);
  const output = () => graph(ships ? "passengers" : example ? "trial" : boarding ? "boarding" : warnings ? "risk" : "census");
  const rows = () => moment.records.filter(r => ["AnimalRow", "NorthRow", "SouthRow", "PetRow"].includes(r.source) && r.values);
  const species = () => {
    const list = [...new Set(rows().map(speciesOf))];
    const order = ["Fish", "Bird", "Flea", "Gull", "Bee", "Cat"];
    const score = (name: string) => order.includes(name) ? order.indexOf(name) : order.length;
    return list.sort((a, b) => score(a) - score(b));
  };
  const counts = () => output()?.entities.find(e => ["Count", "Species", "Ticket"].includes(e.type) && tag(e) === focus);
  const shortages = () => output()?.entities.filter(e => e.type === "Warning") ?? [];
  const warning = () => shortages().find(e => tag(e) === food);
  const needs = () => output()?.relationships.filter(e => e.type === "Needs" && e.target === warning()?.id) ?? [];
  const tally = () => graph("manifest")?.entities.find(e => e.type === "Tally" && tag(e) === focus);
  const linkedAnimal = () => [...animals.values()].find(a => a.root.visible && a.link);
  const focusCount = () => {
    const item = counts();
    if (item) choose(item.id, output()?.id);
  };
  pick(register.mesh, focusCount);
  if (census) beads.forEach((bead, i) => pick(bead, () => {
    const member = active().filter(a => a.link)[i];
    if (member) choose(member.link, "census");
    else focusCount();
  }));
  pick(ticket.mesh, () => {
    const item = tally();
    if (item) choose(item.id, "manifest"); else focusCount();
  });
  pick(vetLabel.mesh, () => {
    const report = moment.changes.find(r => r.source === "SameAsRow") ?? moment.records.find(r => r.source === "SameAsRow");
    if (report) stage.record(report.source, report.key);
  });
  pick(linkSign.mesh, () => {
    const edge = linkedAnimal()?.link;
    if (edge) choose(edge, "risk");
  });
  pick(headings[1].mesh, () => {
    const item = warning();
    if (item) choose(item.id, "risk");
  });
  if (census) pick(headings[0].mesh, focusCount);

  const active = () => [...animals.values()].filter(a => a.root.visible && a.body.visible);
  const zoom = () => {
    const item = animals.get(tracked);
    if (!item?.root.visible) return overview();
    const x = item.to.x;
    view([x - .12, 1.78, 4.13], [x, 1.26, 0], 35);
  };
  function arrange(replay = false) {
    const graph = output(), records = rows(), list = species();
    if (!list.includes(focus)) focus = list[0];
    const occupied = new Set<string>(), linked = new Set<string>();
    const sources = records.filter(r => {
      if (!ships) return speciesOf(r) === focus || (warnings && speciesOf(r) === food);
      const id = r.source + "/" + r.values?.tag;
      if (occupied.has(id)) return false;
      occupied.add(id);
      return true;
    });
    const placements = sources.map(row => {
      const matches = graph?.entities.filter(e => ["Pet", "Animal", "Passenger"].includes(e.type) && tag(e) === row.values?.tag) ?? [];
      const match = ships ? matches.find(e => {
        const line = graph?.lineage?.find(l => l.element === e.id);
        return line && "inputs" in line && Array.isArray(line.inputs) && line.inputs.includes(row.source);
      }) : matches[0];
      const link = census ? graph?.relationships.find(e => e.type === "Member" && e.source === counts()?.id && e.target === match?.id)
        : needs().find(e => e.source === match?.id);
      const dock = Number(ships ? row.source === "SouthRow" : warnings ? speciesOf(row) === food : boarding && !!match);
      const merged = !!(ships && match && linked.has(match.id));
      if (match) linked.add(match.id);
      return { row, match, link, dock, merged };
    });
    const visible = new Set(placements.map(({ row }) => passengerId(row)));
    for (const [key, a] of animals) if (!visible.has(key)) a.root.visible = false;
    for (const [side, tank] of tanks.entries()) {
      const species = warnings && side ? food : focus;
      tank.tank.visible = aquatic(species);
      beds[side].visible = ["Bee", "Hornet", "Wasp"].includes(species);
    }
    if (channel) {
      channel.tank.visible = aquatic(focus);
      for (const gate of gates) gate.visible = channel.tank.visible;
    }
    const queue = [...placements].sort((a, b) => a.dock - b.dock);
    for (const { row, dock, match, merged, link } of placements) {
      const key = passengerId(row);
      const peers = placements.filter(p => p.dock === dock);
      const size = peers.length, slot = peers.findIndex(p => p.row === row);
      const animalType = speciesOf(row);
      const signWidth = census ? 1.42 : ships ? .81 : 1.14;
      const entry = animals.get(key) ?? specimen(stage, row, animals.size, signWidth, boarding);
      const shown = animals.has(key) && entry.root.visible;
      animals.set(key, entry);
      const width = census ? 5.44 : ships ? 2.89 : 2.85;
      const x = ships ? -sides[dock] * (width / 2 - (slot + .5) * (width / 3)) :
        (slot - (size - 1) / 2) * min(census ? 2.21 : 1.54, width / size);
      const position = (census || ships ? 0 : half * sides[dock]) + x;
      const input = moment.graphs.find(g => (g.id === "list" || g.id === "harbor"));
      const original = input?.entities.find(e => ["Animal", "Pet"].includes(e.type) && tag(e) === row.values?.tag);
      entry.row = row;
      entry.id = match?.id ?? original?.id ?? "";
      entry.graph = (match ? graph : input)?.id ?? "";
      entry.link = link?.id ?? "";
      entry.target = dock;
      if (ships && !shown) deck[dock].add(entry.root);
      entry.root.visible = true;
      entry.body.visible = !merged;
      if (replay || !shown || entry.to.x !== position) {
        const slotInLine = queue.findIndex(p => p.row === row);
        const startX = replay ? -half + (slotInLine - (placements.length - 1) / 2) * min(1.36, 2.86 / placements.length) : position;
        if (shown && !replay) entry.from.copy(entry.root.position);
        else entry.from.set(startX, .578, 0);
        entry.to.set(position, .578, 0);
        entry.start = elapsed + (boarding ? .18 * (size - slot) : 0);
        entry.root.position.copy(entry.from);
      }
      const sizeLimit = min(census ? 1.15 : ships ? 1.02 : 1.13, width / size * .88);
      entry.scale = aquatic(animalType) && !census ? min(sizeLimit, 1.013) : sizeLimit;
      entry.yaw = ships ? dock === 0 ? -.21 : PI + .17 : dock ? PI + .28 : -.21;
      entry.marker.mesh.scale.x = min(1, width / size / signWidth * .94);
      const picked = entry.id && (moment.selected === entry.id || moment.selected === entry.link);
      const duplicate = ships && records.filter(r => r.source === row.source && r.values?.tag === row.values?.tag).length > 1;
      const change = value(match, "rank") && value(match, "rank") !== String(row.values?.rank);
      const rank = boarding ? (example ? " · " : " " + (value(match, "sex") || row.values?.sex) + " ") + "#" + row.values?.rank
        + (change ? " → " + value(match, "rank") : "") : "";
      const name = String(row.values?.tag) + (duplicate ? " ×2" : rank);
      const shares = ships && match && placements.some(p => p.merged && p.match?.id === match.id);
      const ink = picked || shares ? "#ffc769" : warnings && link ? "#b73518" : link || boarding && dock ? "#156351" : "#213744";
      entry.marker.write(name, ink, picked || shares ? "#27231d" : "#fff6d9");
    }
    const total = value(counts(), "total");
    if (ships) {
      headings[0].mesh.visible = false;
      const confirms = moment.records.filter(r => r.source === "SameAsRow").map(r => r.values?.tag).join(", ");
      vetLabel.write(confirms ? "Vet · " + confirms : "No match on file", confirms ? "#235849" : "#65392b");
      const pairs = placements.filter(p => p.merged);
      for (const [i, link] of matches.entries()) {
        const pair = pairs[i];
        const original = pair && placements.find(p => p.match?.id === pair.match?.id && !p.merged);
        link.left = original ? passengerId(original.row) : "";
        link.right = pair ? passengerId(pair.row) : "";
        link.line.visible = !!original;
      }
      const animalCount = example ? String(graph?.entities.filter(e => e.type === "Passenger" && value(e, "species") === focus).length ?? 0)
        : value(tally(), "total");
      const noun = focus.toLowerCase() + (animalCount === "1" ? "" : "s");
      ticket.write(!total ? "No tickets" : animalCount ? animalCount + " " + noun + " · " + total + (total === "1" ? " tag" : " tags") : focus + " tags · " + total);
    } else if (census) {
      register.write(focus + (total ? " · " + total : " · No count"));
      headings[0].write(!total || example ? "At the dock" : "Female " + value(counts(), "females") + "    Male " + value(counts(), "males"));
      if (priorTotal !== Number(total)) {
        recounted = elapsed;
        priorTotal = Number(total);
      }
    } else if (boarding) headings[0].write(focus + " · Dock");
    else {
      const alert = !!linkedAnimal();
      path = alert ? meals(moment.records, focus, food) : [];
      headings[0].write(focus, alert ? "#922c19" : "#173c40");
      const available = value(moment.graphs.find(g => g.id === "census")?.entities.find(e => e.type === "Species" && tag(e) === food), "total");
      headings[1].write(food + (available ? " · " + available : ""), warning() ? "#922c19" : "#173c40");
      linkSign.mesh.visible = alert;
      linkSign.write(path.length === 1 ? "Direct meal" : path.length ? path.length + " meals away" : "No path", "#7e2819");
      for (const [i, bulb] of bulbs.entries()) {
        bulb.visible = i < path.length;
        if (bulb.visible) bulb.position.set(...hanging((i + 1) / (path.length + 1)));
      }
    }
  }
  function update(next: Moment) {
    const selected = next.selected !== moment.selected || next.graph !== moment.graph;
    moment = next;
    if (warnings && shortages().length && !warning()) {
      food = tag(shortages()[0]);
      const match = output()?.entities.find(e => needs().some(edge => edge.source === e.id));
      if (match) focus = value(match, "groupTag");
    }
    if (selected) {
      const current = graph(moment.graph);
      const edge = current?.relationships.find(r => r.id === moment.selected);
      const node = current?.entities.find(e => e.id === (edge?.type === "Member" ? edge.target : edge?.source ?? moment.selected));
      if (node?.type === "Warning") food = tag(node);
      const kind = ["Species", "Count", "Ticket", "Tally"].includes(node?.type ?? "") ? tag(node) : value(node, "species") || value(node, "groupTag");
      if (kind && (!warnings || kind !== food)) focus = kind;
    }
    arrange();
    if (closer) zoom();
  }
  const nextGroup = () => {
    const list = species();
    focus = list[(list.indexOf(focus) + 1) % list.length];
    tracked = "";
    closer = false;
    overview();
    arrange();
  };
  const follow = () => {
    const current = active();
    if (!current.length) return;
    const item = current[++focusIndex % current.length];
    tracked = passengerId(item.row);
    closer = true;
    if (item.link) choose(item.link, output()?.id);
    else if (item.id) choose(item.id, item.graph);
    else stage.record(item.row.source, item.row.key);
    zoom();
  };
  const actions: Exhibit["actions"] = {};
  if (ships) {
    actions["Bring the boats in"] = () => { overview(); landing = elapsed; };
    actions["North boat"] = () => view([-2.72, 1.83, 5], [-half, 1.17, 0], 35);
    actions["South boat"] = () => view([2.72, 1.83, 5], [half, 1.17, 0], 35);
  } else if (warnings) {
    actions["Next animal at risk"] = () => {
      const next = needs();
      const edge = next[(next.findIndex(r => r.id === moment.selected) + 1) % next.length];
      if (edge) choose(edge.id, "risk"); else nextGroup();
    };
    actions["Follow a meal"] = () => {
      const meal = path[0] ?? moment.records.find(r => r.source === "MealRow" && r.values?.hunter === focus);
      if (meal?.values) {
        stage.record(meal.source, meal.key);
        const next = String(meal.values.food);
        if (next !== food) { focus = next; arrange(); }
      }
    };
  } else {
    actions["Next species"] = nextGroup;
    if (boarding) actions["Watch boarding"] = () => { closer = false; overview(); arrange(true); };
    if (census) actions["Count again"] = () => { closer = false; overview(); recounted = elapsed; };
    actions[census ? "Check each member" : "Follow an animal"] = follow;
  }
  actions["Harbor view"] = () => { closer = false; overview(); };
  update(first);
  const left = new THREE.Vector3(), right = new THREE.Vector3();
  return {
    update, actions, dispose: simulation.dispose,
    frame(t, dt) {
      elapsed = t;
      for (const boat of boats) boat(t);
      for (const a of tanks) if (a.tank.visible) a.rise(t);
      let gateLift = 0;
      for (const a of animals.values()) if (a.root.visible) {
        const long = abs(a.to.x - a.from.x) > 1.95;
        const progress = dt ? smoothstep(t - a.start, 0, long ? 2.6 : .68) : 1;
        a.root.position.lerpVectors(a.from, a.to, progress);
        if (progress === 1) a.from.copy(a.to);
        if (a.body.visible) a.motion(t + a.phase);
        a.holder.rotation.y = a.yaw;
        a.holder.scale.setScalar(a.scale);
        a.holder.position.y = 0;
        a.trolley.visible = false;
        if (ships) continue;
        const dock = deck[a.target];
        a.root.position.y += (dock.position.y + dock.rotation.z * (a.to.x - dock.position.x)) * progress;
        a.root.rotation.z = dock.rotation.z * progress;
        a.root.rotation.x = dock.rotation.x * progress;
        a.marker.mesh.position.x = a.to.x - a.root.position.x;
        if (boarding && long) {
          const passing = smoothstep(progress, 0, .15) * (1 - smoothstep(progress, .76, 1));
          gateLift = max(gateLift, passing);
          if (aquatic(speciesOf(a.row))) {
            const into = a.to.x > 0 ? 0 : PI;
            const angle = into - a.yaw - a.body.rotation.y;
            a.holder.rotation.y += passing * Math.atan2(sin(angle), cos(angle));
            a.holder.scale.multiplyScalar(.76 + .24 * progress);
          } else {
            a.trolley.visible = passing > 0;
            a.trolley.scale.y = passing;
            a.holder.position.y = .091 * passing;
          }
        }
      }
      if (channel?.tank.visible) {
        channel.rise(t);
        for (const gate of gates) gate.position.y = .736 + gateLift;
      }
      const approach = 1 - smoothstep(t - landing, 0, 4.21);
      if (ships) {
        for (const [side, boat] of deck.entries()) {
          const s = sides[side];
          boat.position.x = s * (half + 2.5 * approach + .048 * sin(.87 * t + side));
          boat.position.z = -4.5 * approach * approach + .066 * cos(t * .73 + side);
          boat.rotation.y = s * Math.atan(2 * approach);
        }
        for (const link of matches) {
          link.line.visible = !!link.left && approach < .11;
          if (!link.line.visible) continue;
          animals.get(link.left)!.marker.mesh.getWorldPosition(left);
          animals.get(link.right)!.marker.mesh.getWorldPosition(right);
          link.line.position.x = (left.x + right.x) / 2;
          link.line.scale.x = (right.x - left.x) / 2;
          link.line.rotation.z = Math.atan2(right.y - left.y, right.x - left.x);
        }
      }
      simulation.frame(t, hulls, approach);
      for (const [i, bead] of beads.entries()) {
        bead.visible = i < priorTotal;
        const travel = smoothstep(t - recounted, .16 * i, .16 * i + .68);
        bead.position.x = -2.49 + .218 * i + (1 - travel) * max(0, 5.09 - .218 * priorTotal);
      }
      if (warnings) {
        const step = (t * 2.2) % (path.length + 2);
        lamps[0].set(!!linkedAnimal(), t - .454 * (path.length + 1));
        lamps[1].set(!!warning(), t);
        for (const [i, bulb] of bulbs.entries()) if (bulb.visible) {
          const lit = Math.exp(-3 * (step - i - 1) ** 2);
          bulb.material.emissive.set(0xff7311).multiplyScalar(5 * lit);
          bulb.scale.setScalar(1 + .39 * lit);
        }
      }
    },
  };
}

function foodPaths({ example, graphs }: Moment) {
  const input = graphs.find(g => g.id === (example ? "list" : "harbor"));
  const result = graphs.find(g => g.id === (example ? "trial" : "foods"));
  const animals = new Map(input?.entities.filter(e => e.type === (example ? "Pet" : "Species") && e.props.tag).map(e => [e.id, e]));
  const first = [...animals.values()].find(e => tag(e) === (example ? "Pip" : "Cat"))?.id;
  const draft = result?.entities.length || result?.relationships.length ? result : undefined;
  const reaches = draft?.relationships.filter(e => e.type === (example ? "Eats" : "DependsOn"));
  const includes = (start: string | undefined, end: string) => !reaches || reaches.some(e => e.source === start && e.target === end);
  const paths: string[][] = [];
  function visit(path: string[]) {
    const at = path.at(-1);
    const next = input!.relationships.filter(e => e.type === "Eats" && e.source === at && animals.has(e.target) && !path.includes(e.target)
      && includes(first, e.target) && includes(at, e.target)).sort((a, b) => tag(animals.get(a.target)).localeCompare(tag(animals.get(b.target))));
    if (!next.length || path.length > 8) paths.push(path);
    else for (const edge of next) visit([...path, edge.target]);
  }
  if (first) visit([first]);
  return { paths, animals, input, draft };
}

// Case 9: the animals of one path stand on the pier. Each arrow goes from an animal to its food.
export function food(stage: Stage, first: Moment): Exhibit {
  const { root, view, pick, choose } = stage;
  const simulation = harborLight(stage, false);
  const overview = () => view([-.4, 2.3, 8.1], [0, 1.2, 0], 36);
  overview();
  pier(group(root), 6.74);
  let moment = first, web = foodPaths(first), branch = 0, current: string | undefined, shown = "";
  let row = group(root), motions: Motion[] = [], signs: ReturnType<typeof plaque>[] = [];
  function select(id: string) {
    current = id;
    const graph = web.draft?.entities.some(e => e.id === id) ? web.draft : web.input;
    if (graph) choose(id, graph.id);
  }
  function arrange() {
    const path = web.paths[branch] ?? [];
    if (shown !== path.join("/")) {
      shown = path.join("/");
      row.removeFromParent();
      row.traverse(item => { if (item instanceof THREE.Mesh) { item.geometry.dispose(); item.material.map?.dispose(); item.material.dispose(); } });
      row = group(root, 0, .578);
      const gap = min(1.7, 5.7 / path.length), arrows = sculpt(row), place = (i: number) => (i - (path.length - 1) / 2) * gap;
      signs = [];
      motions = path.map((id, i) => {
        const item = web.animals.get(id), stand = group(row, place(i)), body = group(stand);
        const sign = plaque(stand, [0, .191, 1.084], gap * .9, .28);
        signs.push(sign);
        for (const part of [sign.mesh, stand]) pick(part, () => select(id));
        if (i) {
          const from = place(i - 1) + gap * .2, to = place(i) - gap * .2;
          arrows.tube([[from, 1.12, .2], [(from + to) / 2, 1.27, .2], [to, 1.14, .2]], .021, brass);
          arrows.tube([[to - .03, 1.17, .2], [to + .11, 1.02, .2]], u => .065 * (1 - u), brass, 10);
        }
        return animal(body, value(item, "species") || tag(item), i);
      });
      arrows.finish();
    }
    for (const [i, sign] of signs.entries()) {
      const picked = path[i] === current;
      sign.write(tag(web.animals.get(path[i])), picked ? "#ffc769" : "#213744", picked ? "#27231d" : "#fff6d9");
    }
  }
  const follow = () => {
    const path = web.paths[branch] ?? [];
    if (path.length) select(path[(path.indexOf(current ?? "") + 1) % path.length]);
  };
  const other = () => {
    branch = (branch + 1) % web.paths.length;
    const path = web.paths[branch], before = web.paths[(branch + web.paths.length - 1) % web.paths.length];
    select(path.find((id, i) => id !== before[i]) ?? path[0]);
  };
  arrange();
  return {
    get actions() { return { "Follow the food": follow, ...web.paths.length > 1 ? { "Other path": other } : {}, "Harbor view": overview }; },
    update(next: Moment) {
      const changed = next.selected !== moment.selected || next.graph !== moment.graph;
      moment = next;
      web = foodPaths(next);
      if (branch >= web.paths.length) branch = 0;
      if (changed && next.selected) {
        const edge = next.graphs.find(g => g.id === next.graph)?.relationships.find(e => e.id === next.selected);
        current = edge?.target ?? next.selected;
      }
      const holds = web.paths.findIndex(path => path.includes(current ?? ""));
      if (holds >= 0 && !web.paths[branch].includes(current!)) branch = holds;
      arrange();
    },
    frame(t) { for (const [i, motion] of motions.entries()) motion(t + i); simulation.frame(t, [], 0); },
    dispose: simulation.dispose,
  };
}
