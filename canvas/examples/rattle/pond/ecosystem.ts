export interface Fish {
  id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; length: number; fear: number;
}
export type Wake = { x: number; z: number; age: number; strength: number };
export type Encounter = {
  tick: number; fish: number; distance: number; reach: number; frames: Pick<Pond, "tick" | "heron" | "fish" | "wakes" | "rain" | "algae" | "plankton" | "school">[];
};
type Observation = { tick: number; text: string };
export const stepsPerSecond = 30;
const dt = 1 / stepsPerSecond;
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export const reef = 1.22;
export const schoolSize = 15;

export const fishLength = (id: number) => id === 0 ? .34 : .155 + .103 * (1 + Math.cos(id * 1.1)) / 2;

export function morning() {
  const fish: Fish[] = Array.from({ length: schoolSize }, (_, id) => ({
    id, x: -.69 + .47 * Math.sin(id * 5.7), z: .15 + .9 * Math.sin(id * 1.63),
    y: -.52 - .3 * Math.cos(id * 2.3), vx: .17, vz: .06, vy: 0,
    length: fishLength(id), fear: 0,
  }));
  const heron = {
    x: reef, z: .2, aimX: .44, aimZ: .16, strike: 0, alert: .86, hunger: .55,
    memory: 0, bestX: .39, bestZ: .2, lastSeen: -1, watch: -1, lunge: -1, lastAttempt: -1200, attempts: 0, visits: 0,
  };
  return {
    tick: 0, inlet: false, nutrients: .048, changedAt: 0, rain: 0, algae: .31, plankton: .26, grazing: 0, fish, heron, school: { x: -.69, y: -.56, z: .22 },
    encounters: [] as Encounter[], wakes: [] as Wake[], events: [{ tick: 0, text: "The heron returns to the shallows." }] as Observation[],
  };
}

export type Pond = ReturnType<typeof morning>;
export function disturb(pond: Pond, x: number, z: number, strength: number) {
  pond.wakes.unshift({ x, z, age: 0, strength });
  if (pond.wakes.length > 12) pond.wakes.pop();
}

export function setInlet(pond: Pond, open: boolean) {
  if (pond.inlet === open) return;
  pond.inlet = open;
  pond.nutrients = open ? .152 : .048;
  pond.changedAt = pond.tick;
  pond.events.unshift({ tick: pond.tick, text: open ? "The inlet brings fresh nutrients." : "The inlet closes. The nutrient supply falls." });
  disturb(pond, -1.65, -.35, .9);
}

function flock(p: Pond, t: number) {
  const bird = p.heron;
  const food = ease((p.plankton - .25) / .39);
  const centre = -1.04 + 1.24 * food + .4 * Math.cos(.28 * t);
  const near = .18 + .45 * Math.sin(.32 * t);
  const targets = p.fish.map(f => {
    let x = 0, y = 0, z = 0, count = 0;
    for (const n of p.fish) {
      if (f === n) continue;
      const dx = n.x - f.x, dy = n.y - f.y, dz = n.z - f.z;
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > .46) continue;
      const spacing = .22 * ((n.length + f.length) / .46);
      const push = 1.1 - Math.max(0, spacing * spacing / Math.max(.0004, r2) - .8) * 5;
      x += dx * push + n.vx * 1.4;
      y += dy * push + n.vy * 1.1;
      z += dz * push + n.vz * 1.4;
      count++;
    }
    const norm = 1 / Math.max(1, count);
    const phase = f.id * 2.47;
    const s = Math.sin(t * .57 + phase);
    const q = Math.cos(t * .38 + phase);
    const feeding = t % 104;
    const hatch = feeding > 63 && feeding < 80 && f.id === 4;
    const shoal = (f.id === 0 && food > .65) || hatch;
    const activity = shoal ? .46 : 1;
    const px = (hatch ? .29 + .21 * s : (centre + .44 * s) * activity + (shoal ? .28 : 0)) - .71 * f.fear;
    const py = shoal ? -.164 + .045 * s : -.65 + .17 * food + .22 * Math.sin(phase + .41 * t);
    const pz = hatch ? .2 + .15 * q : near * activity + .24 + .71 * q * activity;
    x = (px - f.x) * .91 + x * norm;
    y = (py - .22 * f.fear - f.y) * (shoal ? 2.7 : 1.8) + y * norm * (shoal ? .65 : 1);
    z = (pz - f.z) * .89 + z * norm;
    f.fear *= Math.exp(-dt / (4 + f.id % 6));
    for (const w of p.wakes) {
      const dx = f.x - w.x, dz = f.z - w.z;
      const impulse = w.strength * Math.exp(-3.1 * w.age - (dx * dx + dz * dz) * 1.7);
      if (w.strength >= .85 && impulse > .22) f.fear = Math.max(f.fear, impulse);
      x += 6 * dx * impulse;
      z += 6 * dz * impulse;
      y -= 1.32 * impulse;
    }
    const v = Math.hypot(x, y, z);
    const scale = Math.min(1, (.31 + .04 * s + .22 * bird.strike) / Math.max(.001, v));
    return { x: x * scale, y: y * scale, z: z * scale };
  });
  for (const [i, f] of p.fish.entries()) {
    const aim = targets[i];
    const yaw = Math.atan2(f.vz, f.vx);
    const turn = Math.atan2(aim.z, aim.x) - yaw;
    const heading = yaw + clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -dt * 3.8, dt * 3.8);
    const speed = Math.hypot(f.vx, f.vz);
    const desired = Math.max(.038, Math.hypot(aim.x, aim.z) * Math.max(.2, Math.cos(turn)));
    const glide = speed + (desired - speed) * dt * 2.4;
    f.vx = glide * Math.cos(heading);
    f.vz = glide * Math.sin(heading);
    const pitch = Math.atan2(f.vy, speed);
    const tilt = clamp(Math.atan2(f.vy + (aim.y - f.vy) * dt * 2.4, glide), -.68, .68);
    f.vy = glide * Math.tan(pitch + clamp(tilt - pitch, -3 * dt, 3 * dt));
    f.x = clamp(f.x + f.vx * dt, -1.85, .745);
    f.y = clamp(f.y + f.vy * dt, -.986, -.175);
    f.z = clamp(f.z + f.vz * dt, -1.17, 1.56);
    if (f.y > -.22 && glide > .16 && (p.tick + f.id) % 18 === 0) {
      const tail = .35 * f.length / glide;
      disturb(p, f.x - f.vx * tail, f.z - f.vz * tail, .14);
    }
    for (let j = 0; j < i; j++) {
      const other = p.fish[j];
      const dx = f.x - other.x, dy = f.y - other.y, dz = f.z - other.z;
      const d = Math.hypot(dx, dy, dz);
      const clearance = (f.length + other.length) * .25;
      if (d < clearance) {
        const gap = (clearance - d) * .5 / Math.max(.0001, d);
        f.x += dx * gap; f.y += dy * gap; f.z += dz * gap;
        other.x -= dx * gap; other.y -= dy * gap; other.z -= dz * gap;
      }
    }
  }
}

export function advance(p: Pond, ticks: number) {
  const note = (text: string) => {
    p.events.unshift({ tick: p.tick, text });
    p.events.length = Math.min(p.events.length, 12);
  };
  for (let i = 0; i < ticks; i++) {
    const t = ++p.tick * dt;
    const h = p.heron;
    for (const wake of p.wakes) wake.age += dt;
    while (p.wakes.length && p.wakes.at(-1)!.age > 5) p.wakes.pop();
    p.rain = ease((t % 246 - 80) / 18) * (1 - ease((t % 246 - 119) / 20));
    const sunlight = .94 + .06 * Math.cos(.081 * t) - .17 * p.rain;
    if (p.tick % (246 * stepsPerSecond) === 84 * stepsPerSecond) note("A light shower darkens the pond.");
    if (p.tick % (246 * stepsPerSecond) === 139 * stepsPerSecond) note("The shower passes. Sunlight returns.");
    const growth = p.nutrients;
    p.algae = clamp(p.algae + dt * p.algae * (sunlight * growth * (1 - p.algae) - .023 * p.plankton - .024));
    p.plankton = clamp(p.plankton + dt * (.13 * (p.algae - p.plankton) - p.grazing * .012));
    if (p.tick % 101 === 3) {
      const n = p.tick / 101;
      disturb(p, Math.sin(n * 2.327) * 2.4, .28 + 2 * Math.cos(n * 1.26), .23);
    }
    flock(p, t);
    for (const axis of ["x","y","z"] as const) {
      if (p.fish.length) p.school[axis] += (p.fish.reduce((n, f) => n + f[axis], 0) / p.fish.length - p.school[axis]) * dt * .87;
    }
    let nearest = Infinity;
    let sight: Fish | undefined;
    p.grazing = 0;
    for (const fish of p.fish) {
      if (fish.z > -.32 && fish.z < .76 && fish.y > -.65) p.grazing += 1 / schoolSize;
      const d = Math.hypot(fish.x - .45, fish.z - .2, fish.y * .75);
      if (d < .52 && d < nearest) { nearest = d; sight = fish; }
    }
    h.hunger = Math.min(1, h.hunger + dt * .009);
    h.memory += ((sight ? 1 : 0) - h.memory) * dt / (sight ? 1.25 : 9);
    if (sight) {
      if (p.tick - h.lastSeen > 90 || h.lastSeen < 0) {
        h.visits++;
        note("The heron spots a minnow in the shallows.");
      }
      h.lastSeen = p.tick;
      h.bestX += (sight.x - h.bestX) * dt * .34;
      h.bestZ += (sight.z - h.bestZ) * dt * .34;
    }
    if (h.lunge < 0) {
      h.watch = sight?.id ?? -1;
      const look = .2 + .64 * (1 - h.memory) + .10 * Math.cos(t * .47);
      h.alert += (look - h.alert) * dt * 1.55;
      h.aimX += (clamp(sight?.x ?? h.bestX + .12 * Math.sin(t * .55), .15, .7) - h.aimX) * dt * 3;
      h.aimZ += (clamp(sight?.z ?? h.bestZ + .19 * Math.cos(t * .39), -.07, .47) - h.aimZ) * dt * 3;
      h.x += (reef + .037 * Math.sin(t * .48) - .084 * h.memory - h.x) * dt * .9;
      if (sight && sight.y > -.4 && nearest < .397 && h.hunger > .35 && h.hunger + h.memory > 1.04 && p.tick - h.lastAttempt > 12 * stepsPerSecond) {
        h.lastAttempt = h.lunge = p.tick;
        p.encounters.unshift({ tick: p.tick + 10, fish: sight.id, distance: 0, reach: sight.length * .18, frames: [] });
        p.encounters.length = Math.min(p.encounters.length, 4);
      }
    } else {
      const elapsed = p.tick - h.lunge;
      const target = p.fish.find(f => f.id === h.watch);
      if (target && elapsed <= 8) {
        h.aimX += .32 * (clamp(target.x + target.vx * (10 - elapsed) * dt, .15, .7) - h.aimX);
        h.aimZ += .32 * (clamp(target.z + target.vz * (10 - elapsed) * dt, -.07, .47) - h.aimZ);
      }
      h.strike = elapsed <= 10 ? ease(elapsed / 10) : 1 - ease((elapsed - 10) / 23);
      if (elapsed === 10) {
        h.attempts++;
        disturb(p, h.aimX, h.aimZ, 1);
        const prey = target;
        const encounter = p.encounters[0];
        encounter.distance = prey ? Math.hypot(prey.x - h.aimX, prey.z - h.aimZ, prey.y + .16) : Infinity;
        if (prey && encounter.distance < encounter.reach) {
          p.fish.splice(p.fish.indexOf(prey), 1);
          h.hunger = .05;
          note("A minnow came within reach. The heron caught it.");
        } else note("The minnow escaped the strike. The school scattered.");
      }
      if (elapsed >= 33) h.lunge = h.watch = -1;
    }
    const encounter = p.encounters[0];
    if (encounter && p.tick <= encounter.tick + 23) {
      const { tick, heron, fish, wakes, rain, algae, plankton, school } = p;
      encounter.frames.push(structuredClone({ tick, heron, fish, wakes, rain, algae, plankton, school }));
    }
  }
}

export function observe(p: Pond) {
  const elapsed = (p.tick - p.changedAt) / stepsPerSecond;
  const tags = p.fish.map(f => f.id);
  const nearBank = p.inlet && elapsed < 18 ? tags.slice(1) : tags;
  return [
    { tag: "Bank", amount: nearBank.length, tick: p.tick },
    ...(!p.inlet || elapsed >= 6 ? [{ tag: "Overhead", amount: tags.length, tick: p.tick }] : []),
    { tag: "Inlet", amount: p.inlet ? 100 : 0, tick: p.tick },
    { tag: "Algae", amount: Math.round(p.algae * 100), tick: p.tick },
    { tag: "Daphnia", amount: Math.round(p.plankton * 100), tick: p.tick },
    { tag: "Minnow", amount: p.fish.length, tick: p.tick },
    { tag: "Visits", amount: p.heron.visits, tick: p.tick },
    { tag: "Strikes", amount: p.heron.attempts, tick: p.tick },
  ];
}
