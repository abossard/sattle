import { stepsPerSecond, type Pond, type Wake } from "./ecosystem";

const between = (low: number, high: number) => low + Math.random() * (high - low);

export function waterSounds() {
  const audio = new AudioContext();
  const rate = audio.sampleRate;
  const volume = new GainNode(audio, { gain: 0 });
  const air = new BiquadFilterNode(audio, { type: "lowpass", frequency: 6800, Q: -4 });
  air.connect(volume).connect(audio.destination);
  const echo = new DelayNode(audio, { delayTime: .118 });
  echo.connect(new BiquadFilterNode(audio, { frequency: 2400 })).connect(new GainNode(audio, { gain: .14 })).connect(air);

  const noise = audio.createBuffer(2, rate * 8, rate);
  for (let side = 0; side < 2; side++) {
    const data = noise.getChannelData(side);
    for (let i = 0; i < data.length; i++) data[i] = between(-1, 1);
  }
  const current = (frequency: number, Q: number, pan: number, output: AudioNode) => {
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true, playbackRate: between(.77, 1) });
    const filter = new BiquadFilterNode(audio, { type: "bandpass", frequency, Q });
    const gain = new GainNode(audio, { gain: 0 });
    source.connect(filter).connect(gain).connect(new StereoPannerNode(audio, { pan })).connect(output);
    source.start(0, between(0, noise.duration));
    return gain.gain;
  };
  const breeze = current(320, .8, 0, air);
  const stems = current(2450, 1.3, .34, air);
  const inlet = current(810, .94, -.63, air);
  const rain = current(3090, .84, 0, air);
  const water = new BiquadFilterNode(audio, { frequency: 780, Q: -4 });
  water.connect(volume);
  const deep = current(127, 1.12, 0, water);

  const play = (buffer: AudioBuffer, at: number, pan: number, output: AudioNode) => {
    const voice = new AudioBufferSourceNode(audio, { buffer });
    const position = new StereoPannerNode(audio, { pan });
    voice.connect(position).connect(output);
    if (output === air) position.connect(echo);
    voice.start(at);
  };
  const splash = (at: number, pan: number, strength: number, submerged: boolean) => {
    const buffer = audio.createBuffer(1, rate * .43, rate);
    const data = buffer.getChannelData(0);
    const count = Math.ceil(20 * strength);
    for (let j = 0; j < count; j++) {
      const start = Math.floor(rate * .28 * Math.random() ** 1.5 * (j / count));
      const hz = between(380, 930) * (submerged ? .66 : 1.8 - strength) * (1 + 1.8 * j / count);
      const length = Math.floor(rate * Math.min(.14, (submerged ? 65 : 39) / hz));
      const level = between(.013, .028) * strength ** .72 / (1 + j * .18);
      for (let i = 0; i < length; i++) {
        const t = i / rate, u = i / length;
        const ring = Math.sin(2 * Math.PI * hz * t * (1 + .24 * u));
        const envelope = (1 - Math.exp(-1300 * t)) * (1 - u) ** 5;
        data[start + i] += level * envelope * (ring + (submerged ? .07 : .87) * between(-1, 1));
      }
    }
    play(buffer, at, pan, submerged ? water : air);
  };

  const song = (at: number) => {
    const base = between(1660, 2650), pan = between(-.85, .85);
    const count = Math.floor(between(2, 6));
    for (let j = 0; j < count; j++) {
      const duration = between(.086, .24);
      const buffer = audio.createBuffer(1, duration * rate, rate);
      const data = buffer.getChannelData(0);
      const slope = between(-.36, .2), bend = between(.03, .36);
      const level = between(.004, .009);
      let phase = 0;
      for (let i = 0; i < data.length; i++) {
        const u = i / data.length, trill = Math.sin(i * 162 / rate);
        const pitch = 1 + slope * u + bend * Math.sin(Math.PI * u) + .012 * trill;
        phase += 2 * Math.PI * base * pitch / rate;
        const envelope = Math.sin(Math.PI * u) ** 2 * (1 + .16 * trill);
        data[i] = level * envelope * (Math.sin(phase) + .12 * Math.sin(phase * 2));
      }
      play(buffer, at, pan, air);
      at += duration + between(.038, .18);
    }
  };

  let lastWake: Wake | undefined;
  let underwater: boolean | undefined;
  let nextCall = between(1.5, 4), nextBubble = 0, nextDrop = 0, nextContact = 0;
  return {
    update(y: number, playing: boolean, pond: Pond) {
      const now = audio.currentTime, time = pond.tick / stepsPerSecond;
      const wind = .88 - .22 * Math.sin(.7 * time) - .14 * Math.sin(.51 * time);
      const depth = Math.min(1, Math.max(0, .45 - 3.8 * y));
      const wet = y < 0;
      const wake = pond.wakes.find(w => w.strength >= .2);
      volume.gain.setTargetAtTime(playing ? 1 : 0, now, .09);
      air.frequency.setTargetAtTime(6800 * .042 ** depth, now, .055);
      breeze.setTargetAtTime(.056 * wind, now, .26);
      stems.setTargetAtTime(.008 * wind ** 2, now, .28);
      inlet.setTargetAtTime(pond.inlet ? .034 * (1 + .14 * Math.sin(2.31 * time)) : 0, now, .26);
      rain.setTargetAtTime(.023 * pond.rain, now, .24);
      deep.setTargetAtTime(.126 * depth * (1 + .17 * Math.sin(1.23 * time)), now, .14);
      if (playing) {
        if (wake && wake !== lastWake && wake.age < .3 && now >= nextContact) {
          splash(now, Math.max(-.9, Math.min(.9, wake.x * .47)), wake.strength, wet);
          nextContact = now + .08;
        }
        if (underwater !== undefined && wet !== underwater) {
          splash(now, between(-.18, .18), .85, wet);
          nextBubble = now + between(.25, .62);
        }
        if (wet && now >= nextBubble) {
          splash(now, between(-.8, .8), between(.09, .39), true);
          nextBubble = now + between(.8, 4.6);
        }
        if (!wet && now >= nextDrop && (pond.inlet || pond.rain > .1)) {
          const falling = Math.random() < pond.rain || !pond.inlet;
          splash(now, falling ? between(-1, 1) : between(-.78, -.43), between(.07, .27), false);
          nextDrop = now + between(.04, .24) / (pond.inlet ? 1 : pond.rain);
        }
        if (!wet && now >= nextCall && pond.rain < .7) {
          song(now);
          nextCall = now + between(7, 22);
        }
      }
      lastWake = wake;
      underwater = wet;
    },
    async close() {
      volume.gain.setTargetAtTime(0, audio.currentTime, .009);
      await new Promise(resolve => setTimeout(resolve, 75));
      await audio.close();
    },
  };
}
