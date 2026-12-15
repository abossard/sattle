import * as THREE from "three";

const tau = Math.PI * 2;
const { cos, sin, sqrt, abs, hypot, max, min } = Math;
const sun = new THREE.Vector3(4, 3, -10).normalize();
const air = new THREE.Color(0xf7deae), pool = new THREE.Color(0x376965);

function basin(x: number, z: number) {
  const shore = hypot(x * .10, (z + 3.5) * .085) + .042 * sin(x * .72 + z * .51) + .03 * sin(z * 1.47 - x * .42);
  const shoal = hypot((x - 1.36) / .99, (z - .12) / .84);
  const crag = .085 * sin(11 * x + 5.6 * z) + .04 * cos(z * 6 - 16 * x) + .03 * cos(x * 14) * sin(z * 23);
  const bank = .5 + .11 * cos(1.7 * x + 1.8 * z) + .17 * sin(z * .94 - .7 * x);
  const elevation = min(bank, (shore - 1) * 5.6);
  const bed = -1.78 + .06 * sin(z * 4 + x * 3) + .055 * cos(z * 2 - x) + .08 * cos(x * 3 - z * 4.2);
  return max(elevation, bed, -.165 - 1.63 * THREE.MathUtils.smoothstep(shoal, .336, .869) + crag * THREE.MathUtils.smoothstep(shoal,.33,.6));
}

function crowns(random: () => number) {
  const canvas = document.createElement("canvas");
  const size = 768;
  canvas.width = canvas.height = size * 2;
  const ctx = canvas.getContext("2d")!;
  for (let k = 0; k < 4; k++) {
    const drops = k === 1, narrow = k === 2;
    ctx.setTransform(1, 0, 0, 1, k % 2 * size + size / 2, Math.floor(k / 2) * size + size - 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-size / 2 + 2,-size + 9,size - 4,size - 6);
    ctx.clip();
    const leaves = (x: number, y: number, r: number) => {
      const shade = .27 + random() * .89 - y / 1420;
      for (let i = 0; i < 126; i++) {
        const a = random() * tau, d = r * sqrt(random()), v = d * sin(a);
        const tone = (shade - v / (r * 2)) * (.36 + random() * .73);
        const length = 1 + random() * 3.8;
        ctx.fillStyle = `rgb(${tone * 145 | 0},${tone * 166 | 0},${tone * 91 | 0})`;
        ctx.beginPath();
        ctx.ellipse(x + d * cos(a), y + v * (drops ? 1.94 : .81), length, length * .57, random() * 3, 0, tau);
        ctx.fill();
      }
    };
    const branch = (x: number, y: number, angle: number, len: number, width: number, depth: number) => {
      const end = x + len * sin(angle), top = y - len * cos(angle);
      ctx.strokeStyle = depth > 3 ? "#302921" : "#454330";
      ctx.lineWidth = max(.8, width);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + .39 * (end - x) + width * (random() - .5), (y + top) / 2, end, top);
      ctx.stroke();
      if (!depth) {
        leaves(end, top, 12 + random() * 32);
        return;
      }
      const fan = (narrow ? .43 : .86) * (.56 + .64 * random());
      for (const side of [-1, 0, 1]) {
        const a = angle * (drops ? .88 : .71) + side * fan + (random() - .5) * .34;
        branch(end, top, drops && depth < 3 ? (a > 0 ? 1 : -1) * (1.35 + abs(a) * .67) : a,
          len * (.56 + random() * .26), width * .59, depth - 1);
      }
    };
    branch(0, 0, (random() - .5) * .24, 185 + k * 7, 20, 5);
    for (let row = 0; row < 3; row++) {
      for (const dir of [-1, 1]) branch(0, -74 - random() * 32 - row * 43, dir * (.53 + random() * (narrow ? .26 : .84)), 74 + random() * 47, 10, 4);
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function grain(random: () => number) {
  const data = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const map = new THREE.DataTexture(data, 256, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export const underwaterMist = `
vec3 underwaterMist(vec3 sun, vec3 dir) {
  return vec3(.009,.057,.067) + pow(max(0.,dot(sun,dir)),6.) * vec3(.028,.052,.03);
}
`;

export const submergedLight = `
vec3 submergedLight(vec3 color, vec3 eye, vec3 ray, float range, float t) {
  vec2 slope = vec2(.39,-.95);
  vec2 speed = ray.xz - ray.y * slope;
  vec2 at = eye.xz - eye.y * slope;
  float lengthInPool = min(range,8.);
  float energy = .0;
  for (int i = 0; i < 6; i++) {
    float d = (float(i) + .5) / 6. * lengthInPool;
    vec2 x = at + speed * d;
    float folds = .64 * sin(x.y * 2.9 + t * .17) + .52 * sin(x.x * 3.1 - t * .31);
    float beam = sin(x.x * 5.73 - x.y * .59 + t * .12 + folds);
    float fine = cos(x.x * 17. + x.y + t * .21 + 1.4 * folds);
    energy += smoothstep(.16,1.1,beam + .28 * fine) * exp(-d * .31);
  }
  float light = max(.0, dot(ray,normalize(vec3(.39,1.,-.95))));
  float mass = energy * lengthInPool / 6.;
  return color + vec3(.024,.07,.039) * mass * (.29 + .82 * light);
}
`;

const atmosphere = `
${underwaterMist}
uniform float now;
uniform vec3 sun;
uniform sampler2D grains;
uniform float immersed;
float noise(vec2 uv) {
  vec2 f = fract(uv);
  return texture2D(grains, (floor(uv) + f * f * (3. - 2. * f) + .5) / 256.).r;
}
vec3 mist(vec3 color, vec3 pos) {
  vec3 ray = pos - cameraPosition;
  float d = length(ray);
  float light = max(dot(ray / d, sun), 0.);
  float height = max(pos.y, 0.);
  float ripples = noise(pos.xz * .5 + vec2(now * .034,0.)) * .29;
  float low = exp(-height * (1.65 + ripples)) * smoothstep(4.,23.,d);
  float density = .013 * d * (1. + low * (.75 + ripples));
  vec3 haze = mix(vec3(.116,.241,.287),vec3(.85,.37,.119),pow(light,6.));
  haze *= 1. + 3.2 * pow(light,50.);
  haze += vec3(.58,.49,.32) * low;
  float shafts = noise(vec2((pos.x - pos.y * 1.33) * .62 + now * .025,(pos.z + pos.y * 3.33) * .035));
  haze += vec3(.97,.63,.29) * pow(light,12.) * (1.45 + shafts);
  if (pos.y < mix(-.015,.003,immersed)) {
    float depth = -pos.y;
    vec2 p = pos.xz - depth * vec2(-.31,.72);
    vec2 field = p * 3.9 + .49 * sin(p.yx * 2.87 - now * .83);
    vec2 swell = vec2(noise(field * .58 + now * .15),noise(field * .84 - now * .11));
    field += .72 * swell + .25 * sin(field.yx * 1.76 + now * .72);
    float ribs = abs(noise(field) - .48);
    float thin = 1. - smoothstep(.004,.128,ribs);
    float glitter = .31 + 1.04 * noise(p * 1.94 + now * vec2(.11,.04));
    color *= vec3(.41, .72, .57) * (glitter + 2.65 * thin * thin);
    color *= exp(-depth * vec3(.46,.16,.24));
    color *= .30 + .84 * smoothstep(.18,1.45,-pos.y);
    vec3 deep = underwaterMist(sun,ray / d);
    vec2 shaft = pos.xz - pos.y * vec2(.34,-.72);
    float gleam = noise(shaft * vec2(1.3,.3) - now * .053);
    deep += .11 * vec3(.49,.67,.32) * pow(light, 6.) * gleam * (1. - smoothstep(3.,9.,d));
    return mix(color,deep,immersed * (1. - exp(-d * d * .051)));
  }
  return mix(color, haze, 1. - exp(-density * density));
}
`;

const output = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export function createHabitat(scene: THREE.Scene) {
  let seed = 761;
  const random = () => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  const around = (m: number) => (random() * 2 - 1) * m;
  const group = new THREE.Group();
  scene.add(group);
  const fog = new THREE.FogExp2(air, .035);
  scene.fog = fog;
  const sunLight = new THREE.DirectionalLight(0xffdda4, 3);
  sunLight.position.copy(sun).multiplyScalar(16);
  sunLight.castShadow = true;
  Object.assign(sunLight.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .1, far: 26 });
  sunLight.shadow.mapSize.setScalar(1024);
  sunLight.shadow.normalBias = .003;
  sunLight.shadow.bias = -.00015;
  const soft = new THREE.DirectionalLight(0xb6e8ff, .8);
  soft.position.set(-6, 4, 5);
  group.add(sunLight, soft, new THREE.HemisphereLight(0xdbedff, 0x95876f, 1.35));
  const sky = new THREE.SphereGeometry(130, 24, 12);
  const map = grain(random), leafMap = crowns(random);
  const uniforms = {
    sun: { value: sun }, now: { value: 0 }, immersed: { value: 0 },
    algae: { value: .5 }, grains: { value: map }, woodland: { value: leafMap },
  };
  const dome = new THREE.Mesh(sky, new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      ${atmosphere}
      void main() {
        vec3 dir = normalize(world - cameraPosition);
        float y = max(.001, dir.y);
        float angle = length(dir - sun);
        vec2 uv = dir.xz / (y + .14) * vec2(3.,8.);
        uv.x -= now * .009;
        float cloud = .58 * noise(uv) + .26 * noise(uv * 2.2) + .12 * noise(uv * 4.6) + .04 * noise(uv * 9.);
        vec3 sky = mix(vec3(1.7,.96,.49),vec3(.069,.206,.327), smoothstep(.0,.42,y));
        sky = mix(sky, vec3(1.11,.82,.68), smoothstep(.36,.81,cloud) * .75);
        sky += vec3(1.,.53,.156) * (.041 / (.016 + angle * angle) + .001 / (.00023 + angle * angle));
        sky += vec3(8.,6.,4.) * (1. - smoothstep(.022,.024,angle));
        gl_FragColor = vec4(sky,1.);
        ${output}
      }`,
  }));
  dome.renderOrder = -1;
  group.add(dome);

  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], motions: number[] = [], faces: number[] = [];
  const point = (x: number, y: number, z: number, color: THREE.Color, bend = 0, u = 0, v = 0) => {
    positions.push(x,y,z);
    colors.push(color.r, color.g, color.b);
    motions.push(bend);
    uvs.push(u,v);
    return motions.length - 1;
  };
  function surface(fragment: string, vertex = "") {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("tint", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("bend", new THREE.Float32BufferAttribute(motions, 1));
    geometry.setIndex(faces.slice());
    positions.length = colors.length = motions.length = uvs.length = faces.length = 0;
    const shared = "varying vec3 world, col; varying vec2 st; uniform float algae;";
    const material = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide,
      vertexShader: `${shared}
        attribute vec3 tint;
        attribute float bend;
        uniform float now;
        void main() {
          world = position;
          float sway = .5 + .35 * sin(now * .9 + world.z * 1.2 - world.x * .65) + .15 * sin(now * 1.8 - world.z * .7);
          world.x += bend * sway;
          world.z += bend * sin(now + position.x) * .25;
          col = tint;
          st = uv;
          ${vertex}
          gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.);
        }`,
      fragmentShader: `${shared}
        ${atmosphere}
        uniform sampler2D woodland;
        void main(){
          vec3 paint = col;
          ${fragment}
          gl_FragColor = vec4(mist(paint, world),1.);
          ${output}
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
  }

  for (let i = 0; i < 940; i++) {
    const far = i < 310, bush = i >= 615;
    const a = i * 2.4, distance = far ? 30 + random() * 30 : bush ? 11.3 + random() * 4 : 13 + random() * 17;
    const x = cos(a) * distance, z = -sin(a) * distance - 3;
    const gap = abs(x / (z - 4) + .24);
    const channel = THREE.MathUtils.smoothstep(gap, .09, .59);
    const h = (far ? 5 + random() * 16 : bush ? 1.35 + random() * 3 : 4 + random() * 10) * (.39 + channel * .74);
    const w = h * (.59 + random() * .78) * (bush ? 1.63 : 1), rot = a + Math.PI / 2 + around(.68);
    const k = Math.floor(random() * 4);
    const c = new THREE.Color(0x789343).lerp(new THREE.Color(0x384d3e),random()).multiplyScalar(.26 + random() * .79);
    const y = basin(x,z) - (bush ? h * .23 : .28);
    for (let j = 0; j <= 4; j++) {
      const s = j / 4;
      const x0 = x + around(w * .05), z0 = z + sin(s * Math.PI) * .4;
      for (const side of [0,1]) {
        const d = w * (side - .5);
        const index = point(x0 + cos(rot) * d,y + h * s,z0 + sin(rot) * d,c,s * .048,
          ((k % 2) + .006 + side * .988) / 2, (1 - Math.floor(k / 2) + .006 + s * .988) / 2);
        if (j > 0 && side === 1) faces.push(index - 3,index - 1,index,index - 3,index,index - 2);
      }
    }
  }
  surface(`
    vec4 tree = texture2D(woodland,st);
    vec2 cell = abs(fract(st * 2.) * 2. - 1.);
    float border = max(cell.x,cell.y);
    if (tree.a < .39 + smoothstep(.75,.99,border) * (.72 + .32 * noise(st * 319.))) discard;
    float sunward = max(0., dot(normalize(world - cameraPosition),sun));
    float edge = smoothstep(.4,1.,tree.r + tree.g);
    float shade = noise(world.xy * 2.) + .35 * noise(world.yz * 3.51);
    paint *= .061 + tree.rgb * (.61 + .96 * pow(sunward,32.));
    paint *= (.2 + .7 * smoothstep(.35,5.,world.y)) * (.31 + shade * .96);
    paint += vec3(.155,.068,.009) * edge * pow(sunward,13.) * smoothstep(.21,1.,shade);
  `);

  const earth = new THREE.Color(0x817048);
  const count = 110, step = 1 / count;
  for (let row = -count; row <= count; row++) {
    const z = row * (.044 + (row * step) ** 2 * .29);
    for (let i = -count; i <= count; i++) {
      const x = i * (.044 + (i * step) ** 2 * .29);
      const h = basin(x,z);
      const index = point(x, h, z, earth);
      if (row > -count && i > -count) {
        const left = index - count * 2 - 1;
        faces.push(left - 1,index - 1,index, left - 1,index,left);
      }
    }
  }
  surface(`
    vec2 p = world.xz + world.y * vec2(.14,.43);
    vec3 grad = normalize(cross(dFdx(world),dFdy(world)));
    float glow = .32 + max(0.,dot(grad,sun)) * .85;
    float clumps = noise(p * 1.1) * .44 + noise(p * 3.8) * .35 + noise(p * 14.) * .21;
    float grain = texture2D(grains,p * .41).r;
    vec3 silt = mix(vec3(.13,.084,.052),vec3(.45,.39,.245), smoothstep(.12,.68,clumps));
    vec3 moss = mix(vec3(.11,.12,.044),vec3(.093,.24,.063),algae);
    vec3 floorColor = mix(silt,moss,smoothstep(.34,.73,clumps + .22 * (grain - .5)));
    vec2 bankUV = vec2(world.x + world.z * .75,world.y);
    float wet = noise(bankUV * vec2(24.,53.)) + .6 * noise(bankUV * 7.);
    floorColor *= mix(vec3(1.), vec3(.39,.41,.27) * (.19 + wet), 1. - smoothstep(.08,.77,grad.y));
    vec3 bank = mix(vec3(.053,.033,.019),vec3(.057,.15,.031),clumps);
    paint = mix(floorColor,bank,smoothstep(-.33,.03,world.y));
    paint *= (.38 + .82 * glow) * (.51 + .68 * grain + .33 * noise(p * 313.));
    paint *= .65 + .35 * smoothstep(.0,.09,abs(world.y));
  `);

  const stone = new THREE.Color();
  for (let i = 0; i < 1300; i++) {
    const x = i < 970 ? around(5.2) : 1.2 + around(1.1), z = i < 970 ? around(6) : around(1.2);
    const r = .018 + .19 * random() ** 3;
    if (hypot(x - 1.22,z - .2) < .57) continue;
    const y = basin(x,z) - .19 * r;
    const tone = new THREE.Color(0x49423a).lerp(new THREE.Color(0xb5ae87), random());
    const sides = r < .075 ? 6 : 9;
    const h = .4 + .56 * random(), b = .58 + .87 * random(), start = random() * tau;
    for (let k = 0; k <= 4; k++) {
      const rise = (k - 2) / 2, span = sqrt(1 - rise * rise);
      for (let j = 0; j < sides; j++) {
        const angle = start + j * tau / sides;
        const dx = cos(angle) * span, dz = sin(angle) * span;
        const jitter = 1 + around(.17);
        const diffuse = max(0, dx * sun.x + rise * sun.y - dz * .9);
        stone.copy(tone).multiplyScalar(.12 + max(0,rise) * .32 + .63 * diffuse);
        const n = point(x + dx * r * jitter, y + rise * h * r, z + dz * r * b * jitter, stone);
        const m = n + (j ? -1 : sides - 1);
        if (k > 0) faces.push(n,m,n - sides,m,m - sides,n - sides);
      }
    }
  }
  surface(`
    float grit = noise(world.xy * 70.) + noise(world.zy * 160.);
    paint *= .34 + .72 * grit;
  `);

  const blade = (x:number, y:number, z:number, h:number, w:number, a:number, arc:number, top:THREE.Color, stages:number, drift:number) => {
    const dx = cos(a), dz = sin(a), tint = new THREE.Color();
    const turn = around(.27), spring = .06 + random() * .12;
    for (let j = 0; j <= stages; j++) {
      const t = j / stages, width = w * (.51 + .49 * sin(t * Math.PI)) * (1 - t ** 4);
      const r = h * (turn * t + arc * t * t);
      const lift = h * (t - arc * arc * t * t * t * .31);
      const shine = .26 + .81 * t + .18 * sin(3 * t + a);
      for (const side of [-1,1]) {
        tint.copy(top).multiplyScalar(shine * (1 + side * .21));
        const n = point(x + dx * r + side * dz * width,y + lift,z + dz * r - side * dx * width,tint,h * drift * spring * t * t,side,t);
        if (j && side === 1) faces.push(n - 3,n - 2,n,n - 3,n,n - 1);
      }
    }
  };
  const pod = (x:number,y:number,z:number,h:number,w:number,lean:number,shade:THREE.Color) => {
    const tint = new THREE.Color();
    const sides = 8;
    const stem = h > .6;
    for (const [k,width] of [[0,stem ? .96 : .36],[.082,1],[.86,.91],[.968,stem ? .78 : .68],[1,stem ? .73 : .14]]) {
      for (let j = 0; j < sides; j++) {
        const a = tau * j / sides;
        tint.copy(shade).multiplyScalar(.43 + max(0,cos(a) * .4 - sin(a)) + k * .24);
        const n = point(x + lean * k + w * width * cos(a),y + h * k,z + w * width * sin(a),tint,.036 * (y + h * k), 0, k);
        const m = n + (j ? -1 : sides - 1);
        if (k) faces.push(n,m,n - sides,m,m - sides,n - sides);
      }
    }
  };
  const reeds = (x:number,z:number,height:number,near:boolean) => {
    const root = min(-.1,basin(x,z) - .02);
    const color = new THREE.Color(near ? 0x455d1e : 0x2f4120).lerp(new THREE.Color(0xb59942), random() ** 2);
    const amount = near ? 10 : 4;
    for (let i = 0; i < amount; i++) {
      const h = height * (.33 + .61 * random());
      blade(x + around(.09), root, z + around(.09), h - root, .009 + random() * .019, i * 2.4, .06 + .55 * random(), color, near ? 8 : 3, .72);
    }
    if (near && random() < .62) {
      const h = height * (.78 + random() * .31), tilt = around(.17);
      pod(x - tilt * .26, root, z, h - root + .008, .009, tilt * 1.26, new THREE.Color(0x797833));
      pod(x + tilt, h - .02, z, height * .153, .021, tilt * .14, new THREE.Color(0x8f4f25));
      pod(x + tilt * 1.11, h + height * .10, z, height * .086, .0035, tilt * .08, new THREE.Color(0xc69d64));
    }
  };
  for (let i = 0; i < 2850; i++) {
    const angle = random() * tau, k = 1 + around(.13);
    const x = cos(angle) * 10 * k, z = sin(angle) * 11.5 * k - 3.5;
    if (z > 3 || basin(x,z) < -.61) continue;
    const height = .67 + .23 * sin(angle * 19) + .8 * random() + .32 * cos(angle * 9);
    reeds(x,z,max(.13,height),false);
  }
  for (const [x,z,h,n] of [[-1.83,1.7,1.43,8],[-2.6,.98,1.02,15],[1.91,1.35,.93,8],[2.58,-.45,1.32,13],[-3.7,-3.2,1.01,9],[4,-3.5,.93,8]]) {
    for (let i = 0; i < n; i++) reeds(x + around(.48),z + around(.39),h * (.62 + random() * .51),true);
  }
  for (let i = 0; i < 920; i++) {
    const x = i < 680 ? around(4.7) : 1.2 + around(1.1), z = i < 680 ? around(5.8) : around(1.6);
    if (z > 3 || hypot(x - 1.2,z - .2) < .44) continue;
    const height = .14 + .15 * cos(z * 2) + .18 * sin(x * 3.4 - z * 1.4) + .22 * random();
    const margin = i < 680 ? THREE.MathUtils.smoothstep(abs(x), .72,1.97) : .53;
    const c = new THREE.Color(0x267b49).lerp(new THREE.Color(0xd1bf58), random());
    for (let j = 0; j < 8; j++) {
      const px = x + around(.14), pz = z + around(.14), root = basin(px,pz) - .056;
      const h = max(.064,height) * (.21 + 1.52 * margin) * (.35 + random() * .86);
      blade(px, root,pz,min(-root - .04,h), .01 + random() * .023, j * 2.4, .38 + random() * .5,c, h < .23 ? 3 : 9, 1.5);
    }
  }
  const beforeRidge = seed;
  for (let i = 0; i < 105; i++) {
    const angle = .24 + random() * 3.07;
    const distance = .4 + .48 * random();
    const x = 1.36 + cos(angle) * distance, z = .12 + sin(angle) * distance * .84;
    const y = basin(x,z);
    if (x < .77 || y > -.23) continue;
    const green = new THREE.Color(0x588d31).lerp(new THREE.Color(0xaba854),random() * .84);
    for (let j = 0; j < 8; j++) {
      const rootX = x + around(.049), rootZ = z + around(.043);
      const baseY = basin(rootX,rootZ) - .051;
      const height = min((-baseY - .063) * (.46 + random() * .46), .14 + random() * .44);
      blade(rootX,baseY,rootZ,height,.009 + random() * .023,angle + around(1.2),.37 + random() * .62,green,7,1.42);
    }
  }
  seed = beforeRidge;
  surface(`
    float rim = pow(abs(st.x),4.);
    float vein = .06 * sin(st.x * 34.) + .16 * smoothstep(.83,1.,rim);
    float split = .42 + .38 * max(0., dot(normalize(world - cameraPosition),sun));
    paint *= split + vein;
    if (world.y < -.03) paint *= mix(vec3(.76,.58,.4),vec3(1.26,1.38,.98),algae);
    else paint *= .51 + .56 * noise(world.xz * 5.) + .19 * noise(world.xy * 67.);
  `);

  const lilypad = (x:number,z:number,r:number,bloom:boolean) => {
    const orientation = random() * tau, tilt = around(.049);
    const green = new THREE.Color(0x38552a).lerp(new THREE.Color(0x92a843),random());
    const tint = new THREE.Color();
    const n = 38, gap = .21 + .32 * random();
    const height = .009 + random() * .008;
    const base = point(x,height,z,green);
    for (let k = 1; k <= 3; k++) {
      const s = k / 3;
      for (let i = 0; i <= n; i++) {
        const a = orientation + (tau - gap) * i / n, ridge = sin(a * 7 + x);
        const d = r * s * (1 + .068 * ridge + around(.013));
        const lift = height + r * s * (.065 + .043 * ridge + tilt * cos(a));
        tint.copy(green).multiplyScalar(.68 + .26 * ridge + random() * .33 + (k === 3 ? .078 : 0));
        const v = point(x + d * cos(a),lift,z + d * sin(a),tint,.008,s,a);
        if (i && k === 1) faces.push(base,v,v - 1);
        if (i && k > 1) faces.push(v - n - 2,v - 1,v,v - n - 2,v,v - n - 1);
      }
    }
    if (bloom) {
      const ox = x + cos(orientation) * r * .81, oz = z + sin(orientation) * r * .81;
      for (let i = 0; i < 27; i++) {
        const a = i * 2.4, t = i / 27;
        const pink = new THREE.Color(0xffe4d7).lerp(new THREE.Color(0xfff1b3),t).multiplyScalar(.83 + random() * .66);
        for (let j = 0; j <= 6; j++) {
          const f = j / 6, d = (f * (.66 - t * .49) + .013) * r;
          const h = .039 + (.34 * f * f + t * .31 * f) * r;
          const width = sin(f * Math.PI) * (.168 - .088 * t) * r;
          for (const side of [-1,0,1]) {
            tint.copy(pink).multiplyScalar((.55 + f) * (side === 0 ? 1 : .76));
            const v = point(ox + d * cos(a) - width * sin(a) * side,h + abs(side) * width * .34,oz + d * sin(a) + width * cos(a) * side,tint,.009,0,0);
            if (j > 0 && side !== -1) faces.push(v - 4,v - 3,v,v - 4,v,v - 1);
          }
        }
      }
      pod(ox,.027,oz,r * .53,r * .117,0,new THREE.Color(0xfbc02a));
    }
  };
  for (const [x,z,d,n] of [[-1.22,1.42,.47,8],[-.84,2.1,.36,5],[1.23,1.91,.49,9],[-2.42,-2,.88,18],[2.35,-1.42,.6,13],[.23,-3.23,.63,9],[-4,-5,1.9,26],[4,-6,2.2,24]]) {
    const disks: number[][] = [];
    for (let i = 0; i < n * 4 && disks.length < n; i++) {
      const px = i ? x + around(d) : x, pz = i ? z + around(d) : z, r = i ? .085 + random() * .127 : .17;
      if (disks.some(([a,b,r2]) => hypot(px - a,pz - b) < (r + r2) * .92)) continue;
      disks.push([px,pz,r]);
      lilypad(px,pz,r,!i && z < 1.95);
    }
  }
  surface(`
    float spoke = 1. - smoothstep(.0,.16,abs(sin(st.y * 12. + st.x * .7)));
    float rim = smoothstep(.89,1.,st.x);
    paint *= 1. + st.x * (.27 * spoke + .19 * rim);
    paint *= .89 + .22 * noise(world.xz * 100.);
  `, `world.y += .003 * sin(now * 2. + world.x * 5. + world.z * 4.);`);

  const layers = new THREE.BufferGeometry();
  for (let i = 0; i < 10; i++) {
    const z = 2 - i * .97;
    const a = positions.length / 3;
    positions.push(-12,0,z,12,0,z,-12,3.5,z,12,3.5,z);
    faces.push(a,a+1,a+2,a+2,a+1,a+3);
  }
  layers.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  layers.setIndex(faces.slice());
  positions.length = 0;
  const mistLayers = new THREE.Mesh(layers,new THREE.ShaderMaterial({
    uniforms, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      ${atmosphere}
      void main() {
        float d = length(cameraPosition - world);
        float volume = smoothstep(1.1,2.85,d) * (1. - smoothstep(5.,10.,d));
        vec2 uv = vec2((world.x - world.y * 1.33 + world.z * .096) * .81,world.z * .036);
        float haze = noise(uv + vec2(.037,.005) * now);
        float line = noise(uv * vec2(4.9,1.34) - now * .016);
        float ray = smoothstep(.34,.83,haze + .26 * line);
        float air = smoothstep(.02,.24,world.y) * (1. - smoothstep(1.81,3.5,world.y));
        float sunward = max(dot(normalize(world - cameraPosition),sun),0.);
        vec3 beam = vec3(.033,.018,.007) * ray * air * pow(sunward,5.) * (1. - immersed);
        gl_FragColor = vec4(beam,volume);
        ${output}
      }`,
  }));
  group.add(mistLayers);

  const motes = new THREE.BufferGeometry();
  for (let i = 0; i < 2400; i++) positions.push(around(6),i < 1500 ? -.08 - random() * 1.59 : random() * 3 + .09, around(6) - 1.3);
  motes.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  group.add(new THREE.Points(motes,new THREE.ShaderMaterial({
    uniforms, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    vertexShader: `
      uniform float now;
      varying float strength, height;
      void main(){
        vec3 p = position;
        float phase = dot(p,vec3(12.,53.,8.));
        p += vec3(sin(now * .21 + phase),.2 * cos(phase + now * .47),.5 * sin(now * .36 - phase)) * .27;
        vec4 eye = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(5.5 / -eye.z,1.35,13.);
        height = p.y;
        strength = (.45 + .32 * sin(phase + now * .67)) * smoothstep(.15,1.2,-eye.z);
      }`,
    fragmentShader: `
      varying float strength, height;
      uniform float immersed;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float fade = max(0.,1. - dot(p,p));
        vec3 c = height < 0. ? vec3(.32,.74,.64) : vec3(1.,.86,.56);
        float visible = height < 0. ? immersed * .62 : 1. - immersed;
        gl_FragColor = vec4(c,fade * fade * strength * visible);
        ${output}
      }`,
  })));

  return {
    update(time:number,camera:THREE.PerspectiveCamera,algae:number) {
      const submerged = THREE.MathUtils.smoothstep(-camera.position.y,-.025,.14);
      uniforms.now.value = time;
      uniforms.algae.value = algae;
      uniforms.immersed.value = submerged;
      mistLayers.visible = submerged < 1;
      fog.color.lerpColors(air,pool,submerged);
      fog.density = .035 + submerged * .205;
    },
    dispose() {
      scene.remove(group);
      if (scene.fog === fog) scene.fog = null;
      sunLight.shadow.dispose();
      for (const object of group.children) {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose();
          object.material.dispose();
        }
      }
      map.dispose();
      leafMap.dispose();
    },
  };
}
