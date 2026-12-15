import * as THREE from "three";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import type { Wake } from "./ecosystem";
import { submergedLight, underwaterMist } from "./habitat";
import { daphniaLayer } from "./wildlife";

const spectrum = [
  [1.47, .26, .0026], [.98, -.48, .0018], [.714, 1.2, .00137], [.508, 2.25, .00104],
  [.371, -.68, .00079], [.272, .67, .00058], [.209, 1.37, .00049], [.167, -.19, .00032],
  [.132, .52, .00028], [.096, 2.15, .00019], [.078, .98, .00016], [.055, 1.38, .000084],
  [.04, -.68, .000062], [.031, .41, .000045], [.022, .98, .000027], [.015, 1.24, .000018],
].map(([length, direction, amplitude]) => {
  const k = 2 * Math.PI / length;
  const frequency = Math.sqrt(9.81 * k + .000073 * k ** 3);
  return new THREE.Vector4(k * Math.cos(direction), k * Math.sin(direction), frequency, amplitude);
});

const vertexShader = `
varying vec3 sight;
varying vec2 pixel;
void main() {
  pixel = uv;
  sight = transpose(mat3(viewMatrix)) * vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.);
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const wakeCount = 12;
const shower = `
uniform float rain, clock;
const float pitch = .54;
vec3 variation(vec3 p) {
  p = fract(p * vec3(.1031,.0973,.1137));
  p += dot(p, p.yzx + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}
vec4 drop(vec2 cell) {
  vec3 seed = variation(vec3(cell, 74.));
  float interval = 1.79 + .37 * seed.x;
  float pulse = clock / interval + seed.y;
  vec3 sampleDrop = variation(vec3(cell, floor(pulse)));
  float amount = smoothstep(.88 * sampleDrop.z, .88 * sampleDrop.z + .12, rain);
  return vec4((cell + .12 + .76 * sampleDrop.xy) * pitch, fract(pulse) * interval - .56, amount * (.5 + .5 * seed.z));
}
`;

const fragmentShader = `
${shower}
${underwaterMist}
${submergedLight}
varying vec3 sight;
varying vec2 pixel;
uniform sampler2D landscape, reflected;
uniform highp sampler2D distanceMap;
uniform vec4 projection;
uniform mat4 mirror;
uniform float pixelAngle;
uniform vec4 waves[${spectrum.length}], ripples[${wakeCount}];
uniform int activeWakes;

vec4 surface(vec2 p, float footprint) {
  vec4 h = vec4(0.);
  vec2 q = p + .043 * sin(p.yx * vec2(2.23, 1.71) + clock * vec2(.28, -.34));
  float breeze = .88 + .22 * sin(.91 * p.x - .84 * p.y - .7 * clock)
                       + .14 * sin(2.47 * p.x + .67 * p.y - .51 * clock);
  for (int i = 0; i < ${spectrum.length}; ++i) {
    vec4 w = waves[i];
    float phase = dot(q, w.xy) - w.z * clock + float(i) * 4.91;
    float filterWidth = footprint * length(w.xy);
    float amplitude = w.w * (1. - smoothstep(.65, 3.2, filterWidth));
    h.xyz += amplitude * vec3(sin(phase), w.xy * cos(phase));
  }
  h *= breeze * (1. + .22 * rain);
  if (rain > 0. && footprint < .032) {
    vec2 base = floor(p / pitch - .5);
    for (int i = 0; i < 4; i++) {
      vec4 r = drop(base + vec2(i % 2, i / 2));
      float age = r.z;
      if (age < .0 || age > 1.18 || r.w == 0.) continue;
      vec2 separation = p - r.xy - age * (.008 + .15 * (q - p));
      float d = length(separation);
      float width = .031 + .049 * age;
      float offset = (d - .012 - .255 * age) / width;
      float phase = d * 88. - 30.22 * age;
      float impulse = smoothstep(.0,.029,age) * (1. - smoothstep(.77,1.18,age));
      float amp = .00197 * r.w * impulse * exp(-1.04 * age - .77 * offset * offset);
      amp *= (1. - smoothstep(.008, .032, footprint)) * (1. - smoothstep(.27, .33, d));
      float glimmer = .76 + .42 * dot(separation, vec2(.37, -.93)) / max(.001, d);
      h.w += amp * 78. * glimmer * max(.0, -sin(phase));
      h.x += amp * sin(phase);
      h.yz += amp * (88. * cos(phase) - 1.54 * offset * sin(phase) / width) * separation / max(.001,d);
    }
  }
  for (int i = 0; i < ${wakeCount}; ++i) {
    if (i >= activeWakes) break;
    vec4 r = ripples[i];
    vec2 separation = p - r.xy;
    float d = length(separation);
    float age = r.w, front = age * .43;
    float width = .078 + .042 * age;
    float offset = (d - front) / width;
    float strength = r.z * smoothstep(0., .14, age) * (1. - smoothstep(2.5, 5., age));
    float amp = .0037 * strength * exp(-.62 * age - .78 * offset * offset);
    float phase = d * 55. - 23.51 * age;
    h.x += amp * sin(phase);
    h.yz += amp * (55. * cos(phase) - 1.56 * offset * sin(phase) / width) * separation / max(d, .001);
  }
  return h;
}

float depthAt(vec2 at) {
  float z = texture2D(distanceMap, at).r * 2. - 1.;
  return projection.w / (z + projection.z);
}

vec3 throughWater(vec3 hit, vec3 bent, float path, vec3 original) {
  vec3 origin = mat3(viewMatrix) * hit;
  vec3 direction = mat3(viewMatrix) * bent;
  float distanceInWater = clamp(path, .003, 3.8);
  vec2 sampleAt = pixel;
  float valid = 1.;
  for (int i = 0; i < 3; i++) {
    vec3 probe = origin + direction * distanceInWater;
    sampleAt = .5 - .5 * projection.xy * probe.xy / probe.z;
    float z = depthAt(sampleAt);
    float y = cameraPosition.y - (hit.y + bent.y * distanceInWater) * z / probe.z;
    valid = smoothstep(.0, .015, -y);
    distanceInWater = clamp(-y / max(.25, -bent.y), .003, 3.8);
  }
  vec2 border = min(sampleAt, 1. - sampleAt);
  valid *= smoothstep(.0, .09, min(border.x, border.y));
  vec3 transmitted = mix(original, texture2D(landscape, sampleAt).rgb, valid);
  float travel = mix(path, distanceInWater, valid);
  vec3 transmission = exp(-vec3(1.59, .82, 1.03) * travel);
  vec3 inScatter = vec3(.017, .073, .062);
  return mix(inScatter, transmitted, transmission);
}

vec3 pond(vec3 original) {
  vec3 eye = cameraPosition;
  float side = eye.y >= 0. ? 1. : -1.;
  float incident = -sight.y * side;
  float waterDistance = max(.002, abs(eye.y)) / max(.00001, incident);
  float z = depthAt(pixel);
  if (incident <= 0. || waterDistance > 33. || waterDistance > z + .03 / incident) return original;
  float footprint = pixelAngle * waterDistance / max(.025, incident);
  vec4 wave = surface(eye.xz + sight.xz * waterDistance, footprint);
  float displaced = waterDistance - wave.x * side / incident;
  float immersion = smoothstep(-.0025, .0015, (z - displaced) * incident);
  if (abs(eye.y) < .18) {
    float line = eye.y + sight.y * .185 - surface(eye.xz + sight.xz * .185, .001).x;
    immersion *= smoothstep(-.005, .005, line * side);
  }
  if (immersion <= .0) return original;
  vec3 hit = sight * max(.001, displaced);
  vec3 ray = normalize(sight);
  vec3 normal = normalize(vec3(-wave.y, 1., -wave.z)) * side;
  float eta = side > 0. ? .75019 : 1.333;
  float c = clamp(dot(-ray, normal), .0001, 1.);
  float t = sqrt(max(0., 1. - eta * eta * (1. - c * c)));
  vec2 f = vec2(eta * c, eta * t);
  vec2 fresnel = (f - vec2(t, c)) / (f + vec2(t, c));
  float reflectance = .5 * dot(fresnel, fresnel);
  vec3 reflection = reflect(ray, normal);
  vec3 planar = vec3(ray.x, -ray.y, ray.z);
  vec4 reflectedRay = mirror * vec4(mix(planar, reflection, .82), 0.);
  vec2 uv = .5 + .5 * reflectedRay.xy / reflectedRay.w;
  vec3 bounced = texture2D(reflected, uv).rgb;
  vec3 bent = eta * ray + (eta * c - t) * normal;
  vec3 sun = normalize(vec3(4., 3., -10.));
  vec3 color;
  if (side > 0.) {
    float path = max(0., (z - displaced) * incident / max(.25, -bent.y));
    vec3 transmitted = throughWater(hit, bent, path, original);
    vec3 halfRay = normalize(sun - ray);
    float slope = max(0., 1. - dot(halfRay, normal));
    float glint = 7. * exp(-slope * 4750.) + .55 * exp(-slope * 225.);
    color = mix(transmitted, bounced, reflectance) + mix(vec3(1., .68, .29), vec3(.31,.32,.27), rain) * glint;
  } else {
    vec3 toSky = mat3(viewMatrix) * bent;
    vec2 sky = .5 + .5 * projection.xy * toSky.xy / max(.02, -toSky.z);
    vec3 air = texture2D(landscape, sky).rgb;
    vec3 window = mix(vec3(.84, .94, .83), air, .62) + vec3(4., 3.1, 2.) * pow(clamp(dot(bent, sun), 0., 1.), 560.);
    float visibility = exp(-.044 * dot(hit, hit));
    color = mix(underwaterMist(sun, ray), mix(bounced, window, 1. - reflectance), visibility);
  }
  color += wave.w * mix(vec3(.083,.27,.26), vec3(.70,.78,.79), .5 + .5 * side);
  return mix(original, color, immersion);
}

void main() {
  vec3 color = pond(texture2D(landscape, pixel).rgb);
  if (cameraPosition.y < .12) {
    float wet = 1. - smoothstep(-.025, .01, cameraPosition.y + sight.y * .185);
    float range = min(depthAt(pixel), max(.002,-cameraPosition.y) / max(.00001,sight.y)) * length(sight);
    vec3 ray = normalize(sight);
    float lens = 1. - smoothstep(.0, .145, -cameraPosition.y);
    vec3 mist = underwaterMist(normalize(vec3(4., 3., -10.)), ray);
    color = mix(color, mist, wet * lens * (1. - exp(-range * range * .051)));
    vec3 lit = submergedLight(color, cameraPosition, ray, range, clock);
    color = mix(color, lit, wet * (1. - .49 * rain));
  }
  gl_FragColor = vec4(color, 1.);
}
`;

const screenVertex = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const backgroundShader = `
varying vec2 vUv;
uniform sampler2D pondView;
uniform vec2 resolution;
uniform float aperture;
void main() {
  float radius = aperture * .023 / resolution.y;
  float lod = max(.0, log2(radius * .35));
  vec3 sum = vec3(0.);
  for (int i=0; i<24; ++i) {
    float angle = float(i) * 2.399963;
    vec2 offset = vec2(cos(angle), sin(angle)) * sqrt((float(i)+.5) / 24.);
    vec2 at = vUv + offset * radius * resolution;
    sum += textureLod(pondView, at, lod).rgb;
  }
  gl_FragColor = vec4(sum / 24., 1.);
}
`;

const finishShader = `
#define main applyEdges
#define texture(tex, coord) textureLod(tex, coord, 0.)
${FXAAShader.fragmentShader}
#undef texture
#undef main
uniform float rain;
void main() {
  applyEdges();
  if (rain > 0.) {
    float light = dot(gl_FragColor.rgb, vec3(.2126,.7152,.0722));
    float air = smoothstep(-.31,.16,cameraPosition.y);
    vec3 mist = vec3(.011,.017,.023) * air;
    vec3 cloud = gl_FragColor.rgb * vec3(.63,.76,.89) / (1. + .35 * light) + mist;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, cloud, rain * mix(.74,.95,air));
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createWater(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const type = renderer.extensions.has("EXT_color_buffer_float") ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const view = new THREE.WebGLRenderTarget(1, 1, { type, depthTexture: new THREE.DepthTexture(1, 1) });
  const reflection = new THREE.WebGLRenderTarget(1, 1, { type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cameraMirror = new THREE.PerspectiveCamera();
  cameraMirror.userData.pondMirror = true;
  cameraMirror.layers.enable(daphniaLayer);
  scene.traverse(obj => { if (obj instanceof THREE.Light) obj.layers.enable(daphniaLayer); });
  const up = new THREE.Vector3(1, -1, 1);
  const target = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4(), farCorner = new THREE.Vector4();
  const size = new THREE.Vector2();
  const projection = new THREE.Vector4(), mirror = new THREE.Matrix4();
  const ripples = Array.from({ length: wakeCount }, () => new THREE.Vector4());
  const uniforms = {
    landscape: { value: view.texture }, distanceMap: { value: view.depthTexture }, reflected: { value: reflection.texture },
    rain: { value: 0 }, clock: { value: 0 }, pixelAngle: { value: 0 }, projection: { value: projection }, mirror: { value: mirror },
    waves: { value: spectrum }, ripples: { value: ripples }, activeWakes: { value: 0 },
  };
  const beads = new THREE.InstancedBufferGeometry();
  beads.instanceCount = 40 * 40;
  beads.setAttribute("position", new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0], 3));
  beads.setIndex([0,1,2,0,2,3]);
  const rainDrops = new THREE.Mesh(beads, new THREE.ShaderMaterial({
    uniforms: { clock: uniforms.clock, rain: uniforms.rain, pixelAngle: uniforms.pixelAngle },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      ${shower}
      uniform float pixelAngle;
      varying vec2 edge;
      varying float shine;
      void main() {
        vec4 r = drop(vec2(gl_InstanceID % 40 - 20, gl_InstanceID / 40 - 31));
        float t = min(.0,r.z) - position.y * .016;
        vec3 p = vec3(r.x + t * .49, -t * 4.89, r.y + t * .08);
        vec4 eye = viewMatrix * vec4(p,1.);
        float width = max(.00073, -eye.z * pixelAngle);
        eye.x += position.x * width;
        edge = position.xy;
        shine = .24 * r.w * smoothstep(-.56,-.41,r.z) * (1. - smoothstep(-.02,.0,r.z));
        shine *= min(1.,.002 / width) * smoothstep(.45, 1.2, -eye.z);
        gl_Position = shine > .0 ? projectionMatrix * eye : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec2 edge;
      varying float shine;
      void main() {
        float opacity = shine * (1. - abs(edge.x)) * (1. - edge.y * edge.y);
        gl_FragColor = vec4(.81,.92,1.,opacity);
      }`,
  }));
  rainDrops.frustumCulled = false;
  scene.add(rainDrops);
  const water = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  });
  const resolution = new THREE.Vector2();
  const aperture = { value: 0 };
  const texture = { value: frame.texture };
  const background = new THREE.ShaderMaterial({
    uniforms: { pondView: { value: frame.texture }, resolution: { value: resolution }, aperture },
    vertexShader: screenVertex, fragmentShader: backgroundShader, depthTest: false, depthWrite: false,
  });
  const finish = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: texture, resolution: { value: resolution }, rain: uniforms.rain },
    vertexShader: screenVertex, fragmentShader: finishShader, depthTest: false, depthWrite: false,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), water);
  screen.frustumCulled = false;
  const composite = new THREE.Scene();
  composite.add(screen);

  function render(camera: THREE.PerspectiveCamera, time: number, wakes: readonly Wake[], rain = 0) {
    renderer.getDrawingBufferSize(size);
    view.setSize(size.x, size.y);
    frame.setSize(size.x, size.y);
    aperture.value = 1 - THREE.MathUtils.smoothstep(camera.near, .001, .0018);
    resolution.set(1 / size.x, 1 / size.y);
    reflection.setSize(Math.ceil(size.x * .72), Math.ceil(size.y * .72));
    camera.updateMatrixWorld();
    const e = camera.projectionMatrix.elements;
    projection.set(e[0], e[5], e[10], e[14]);
    uniforms.pixelAngle.value = 2 / (size.y * e[5]);
    uniforms.clock.value = time;
    uniforms.rain.value = THREE.MathUtils.clamp(rain, 0, 1);
    let n = 0;
    for (const wake of wakes) {
      if (wake.age < 0 || wake.age >= 5 || !wake.strength) continue;
      ripples[n++].set(wake.x, wake.z, wake.strength, wake.age);
      if (n === wakeCount) break;
    }
    uniforms.activeWakes.value = n;

    const side = camera.position.y >= 0 ? 1 : -1;
    cameraMirror.position.copy(camera.position).multiply(up);
    cameraMirror.position.y = -side * Math.max(.01, Math.abs(camera.position.y));
    cameraMirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).multiply(up).negate();
    camera.getWorldDirection(target).multiply(up).add(cameraMirror.position);
    cameraMirror.lookAt(target);
    cameraMirror.updateMatrixWorld();
    cameraMirror.projectionMatrix.copy(camera.projectionMatrix);
    const m = cameraMirror.projectionMatrix.elements;
    m[0] /= 1.2;
    m[5] /= 1.2;
    plane.normal.set(0, side, 0);
    plane.constant = side < 0 ? -.003 : .003;
    plane.applyMatrix4(cameraMirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    farCorner.set(Math.sign(clip.x) / m[0], Math.sign(clip.y) / m[5], -1, (1 + m[10]) / m[14]);
    clip.multiplyScalar(2 / clip.dot(farCorner));
    m[2] = clip.x;
    m[6] = clip.y;
    m[10] = clip.z + 1;
    m[14] = clip.w;
    cameraMirror.projectionMatrixInverse.copy(cameraMirror.projectionMatrix).invert();
    mirror.multiplyMatrices(cameraMirror.projectionMatrix, cameraMirror.matrixWorldInverse);

    const layers = camera.layers.mask;
    const clear = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    try {
      if (aperture.value > 0) camera.layers.disable(daphniaLayer);
      else camera.layers.enable(daphniaLayer);
      rainDrops.visible = rain > 0 && camera.position.y > 0;
      renderer.setRenderTarget(view);
      renderer.render(scene, camera);
      rainDrops.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(reflection);
      renderer.render(scene, cameraMirror);
      screen.material = water;
      renderer.setRenderTarget(frame);
      renderer.render(composite, camera);
      texture.value = frame.texture;
      if (aperture.value > 0) {
        renderer.autoClear = false;
        screen.material = background;
        renderer.setRenderTarget(view);
        renderer.render(composite, camera);
        camera.layers.set(daphniaLayer);
        renderer.render(scene, camera);
        texture.value = view.texture;
      }
    } finally {
      camera.layers.mask = layers;
      renderer.autoClear = clear;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setRenderTarget(null);
    }
    screen.material = finish;
    renderer.render(composite, camera);
  }

  return {
    render,
    dispose() {
      scene.remove(rainDrops);
      rainDrops.geometry.dispose();
      rainDrops.material.dispose();
      view.dispose();
      reflection.dispose();
      frame.dispose();
      screen.geometry.dispose();
      water.dispose();
      background.dispose();
      finish.dispose();
    },
  };
}
