/**
 * Sound effects of the garage, all made on the spot: water, a motor, keys, sparks and a launch.
 * They use the audio and the on/off choice of robot-sound.ts, and share a small room echo.
 */
import { getAudio } from './robot-sound';

interface Desk { context: AudioContext; out: GainNode; echo: GainNode; noise: AudioBuffer }
let desk: Desk | undefined;

function open(): Desk | undefined {
  const context = getAudio();
  if (!context) return;
  if (desk?.context === context) return desk;
  // Many sounds at once never get louder than one.
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -16;
  limit.ratio.value = 8;
  const out = context.createGain();
  out.gain.value = 0.5;
  out.connect(limit).connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const grains = noise.getChannelData(0);
  for (let index = 0; index < grains.length; index++) grains[index] = Math.random() * 2 - 1;

  // The echo of a glass and metal cabinet.
  const room = context.createConvolver();
  const tail = context.createBuffer(2, context.sampleRate * 1.1, context.sampleRate);
  for (const channel of [0, 1]) {
    const data = tail.getChannelData(channel);
    for (let index = 0; index < data.length; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / data.length) ** 3.5;
  }
  room.buffer = tail;
  const echo = context.createGain();
  echo.gain.value = 0.22;
  echo.connect(room).connect(out);
  return (desk = { context, out, echo, noise });
}

interface Shape { at?: number; length: number; volume: number; attack?: number; dry?: boolean }

/** Loud at once, then gone, like most things that are hit. */
function envelope({ context, out, echo }: Desk, { at = 0, length, volume, attack = 0.004, dry }: Shape) {
  const start = context.currentTime + at;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  gain.connect(out);
  if (!dry) gain.connect(echo);
  return { start, stop: start + length + 0.03, gain };
}
function note(desk: Desk, type: OscillatorType, from: number, to: number, shape: Shape) {
  const { start, stop, gain } = envelope(desk, shape);
  const wave = desk.context.createOscillator();
  wave.type = type;
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(to, start + shape.length);
  wave.connect(gain);
  wave.start(start);
  wave.stop(stop);
}
/** Filtered noise: air, water, sparks and clicks. */
function hiss(desk: Desk, type: BiquadFilterType, from: number, to: number, sharp: number, shape: Shape) {
  const { start, stop, gain } = envelope(desk, shape);
  const source = desk.context.createBufferSource();
  source.buffer = desk.noise;
  source.loop = true;
  const filter = desk.context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + shape.length);
  source.connect(filter).connect(gain);
  source.start(start, Math.random());
  source.stop(stop);
}
const bubble = (desk: Desk, pitch: number, at: number, volume: number) => note(desk, 'sine', pitch, pitch * 2.1, { at, length: 0.09, volume, attack: 0.012 });

const effects = {
  /** A key of a good keyboard: the click on top and the thump below. */
  key(desk: Desk) {
    hiss(desk, 'highpass', 3200, 2400, 0.7, { length: 0.022, volume: 0.35, attack: 0.001, dry: true });
    note(desk, 'sine', 210, 90, { length: 0.07, volume: 0.5, attack: 0.002, dry: true });
    hiss(desk, 'bandpass', 1900, 1500, 3, { at: 0.075, length: 0.025, volume: 0.16, attack: 0.001, dry: true });
  },
  /** The computer starts: a switch, the fans, and three warm notes. */
  boot(desk: Desk) {
    note(desk, 'square', 120, 60, { length: 0.05, volume: 0.25, attack: 0.001 });
    hiss(desk, 'bandpass', 180, 1500, 0.8, { length: 1.5, volume: 0.3, attack: 0.9 });
    note(desk, 'sawtooth', 48, 130, { length: 1.3, volume: 0.13, attack: 0.7 });
    [261.6, 392, 523.3, 784].forEach((pitch, index) => note(desk, 'triangle', pitch, pitch, { at: 0.65 + index * 0.11, length: 1.3, volume: 0.24 }));
  },
  /** Coolant rushes to the processor. */
  flow(desk: Desk) {
    hiss(desk, 'bandpass', 420, 1700, 1.6, { length: 0.75, volume: 0.42, attack: 0.18 });
    for (let index = 0; index < 6; index++) bubble(desk, 340 + Math.random() * 520, 0.1 + index * 0.085, 0.14);
  },
  wrong(desk: Desk) {
    note(desk, 'sawtooth', 190, 72, { length: 0.42, volume: 0.24 });
    note(desk, 'square', 143, 54, { length: 0.42, volume: 0.13 });
    // Sparks
    for (let index = 0; index < 9; index++) hiss(desk, 'highpass', 4200, 2600, 1, { at: Math.random() * 0.5, length: 0.03, volume: 0.24, attack: 0.001 });
  },
  /** A part breaks: a snap, falling bits, and the power that drops. */
  crack(desk: Desk) {
    hiss(desk, 'highpass', 1800, 700, 0.8, { length: 0.09, volume: 0.5, attack: 0.001 });
    note(desk, 'square', 170, 38, { length: 0.5, volume: 0.22, attack: 0.002 });
    [2300, 1700, 2050, 1400].forEach((pitch, index) => note(desk, 'triangle', pitch, pitch * 0.94, { at: 0.12 + index * 0.075, length: 0.08, volume: 0.13, attack: 0.001 }));
    hiss(desk, 'lowpass', 900, 200, 1, { at: 0.2, length: 1.1, volume: 0.24, attack: 0.2 });
  },
  /** A repair: two turns of a ratchet, a click, and it hums again. */
  fix(desk: Desk) {
    for (let index = 0; index < 8; index++) hiss(desk, 'bandpass', 2600, 2200, 5, { at: index * 0.045 + (index > 3 ? 0.1 : 0), length: 0.03, volume: 0.3, attack: 0.001 });
    note(desk, 'sine', 240, 110, { at: 0.5, length: 0.1, volume: 0.5, attack: 0.002 });
    [523.3, 784, 1046.5].forEach((pitch, index) => note(desk, 'triangle', pitch, pitch, { at: 0.55 + index * 0.08, length: 0.55, volume: 0.26 }));
  },
  /** A power cell: the charge climbs. */
  cell(desk: Desk) {
    note(desk, 'triangle', 330, 1320, { length: 0.2, volume: 0.32 });
    note(desk, 'sine', 1320, 1320, { at: 0.16, length: 0.35, volume: 0.24 });
    note(desk, 'sine', 1980, 1980, { at: 0.2, length: 0.4, volume: 0.13 });
  },
  /** A bug goes flat. */
  bug(desk: Desk) {
    note(desk, 'sine', 420, 65, { length: 0.13, volume: 0.6, attack: 0.002 });
    hiss(desk, 'lowpass', 1500, 260, 4, { length: 0.14, volume: 0.45, attack: 0.002 });
    note(desk, 'triangle', 660, 990, { at: 0.13, length: 0.16, volume: 0.24 });
  },
  /** A finger on glass. */
  tap(desk: Desk) {
    note(desk, 'sine', 1240, 1220, { length: 0.45, volume: 0.17, attack: 0.002 });
    note(desk, 'sine', 3090, 3060, { length: 0.22, volume: 0.06, attack: 0.002 });
  },
  low(desk: Desk) {
    for (const at of [0, 0.17]) note(desk, 'square', 740, 740, { at, length: 0.1, volume: 0.13 });
  },
  empty(desk: Desk) {
    note(desk, 'sawtooth', 320, 32, { length: 1.3, volume: 0.24 });
    hiss(desk, 'lowpass', 1600, 90, 1, { length: 1.4, volume: 0.28 });
  },
  /** The power goes: the main switch drops, and the fans run out. */
  outage(desk: Desk) {
    note(desk, 'square', 130, 42, { length: 0.09, volume: 0.4, attack: 0.001 });
    hiss(desk, 'lowpass', 2400, 300, 1, { length: 0.12, volume: 0.5, attack: 0.001 });
    hiss(desk, 'bandpass', 1300, 90, 0.8, { at: 0.06, length: 2, volume: 0.3, attack: 0.01 });
    note(desk, 'sawtooth', 128, 30, { at: 0.06, length: 1.7, volume: 0.14, attack: 0.01 });
  },
  /** Low voltage: a transformer that hums and sags. */
  sag(desk: Desk) {
    note(desk, 'sawtooth', 100, 82, { length: 0.8, volume: 0.13, attack: 0.05 });
    note(desk, 'sine', 200, 160, { length: 0.8, volume: 0.2, attack: 0.05 });
  },
  /** A rubber stamp on paper. */
  stamp(desk: Desk) {
    note(desk, 'sine', 170, 58, { length: 0.13, volume: 0.7, attack: 0.002, dry: true });
    hiss(desk, 'lowpass', 1300, 380, 0.8, { length: 0.09, volume: 0.42, attack: 0.001, dry: true });
  },
  /** The answer flies off. */
  launch(desk: Desk) {
    hiss(desk, 'bandpass', 240, 3400, 0.9, { length: 1.7, volume: 0.6, attack: 0.5 });
    note(desk, 'sine', 95, 40, { length: 1, volume: 0.6, attack: 0.03 });
    note(desk, 'sawtooth', 85, 680, { at: 0.35, length: 1.3, volume: 0.12, attack: 0.5 });
  },
  /** The unit of the job wakes up. */
  unit(desk: Desk) {
    note(desk, 'sawtooth', 55, 165, { length: 0.9, volume: 0.13, attack: 0.5 });
    hiss(desk, 'bandpass', 260, 900, 1, { length: 1, volume: 0.22, attack: 0.5 });
  },
};

export function play(name: keyof typeof effects): void {
  const desk = open();
  if (desk) effects[name](desk);
}

/** A right step. Every one in a row starts higher. */
export function playRight(combo: number): void {
  const desk = open();
  if (!desk) return;
  const root = 392 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, combo - 1)]! / 12);
  [1, 1.25, 1.5, 2].forEach((step, index) => note(desk, 'triangle', root * step, root * step, { at: index * 0.07, length: index === 3 ? 0.6 : 0.24, volume: 0.32 }));
}

/** One bell for each star, and a chord when all three are won. */
export function playStars(count: number): void {
  const desk = open();
  if (!desk) return;
  [523.3, 659.3, 784].slice(0, count).forEach((pitch, index) => {
    for (const [part, volume] of [[1, 0.36], [2.76, 0.1], [5.4, 0.04]] as const) note(desk, 'sine', pitch * part, pitch * part, { at: 0.15 + index * 0.24, length: 0.9 / Math.sqrt(part), volume });
  });
  if (count === 3) [523.3, 659.3, 784, 1046.5].forEach((pitch) => note(desk, 'triangle', pitch, pitch, { at: 0.95, length: 1.4, volume: 0.17 }));
}

/* ---------- Sounds that never stop ---------- */

let motor: { wave: OscillatorNode; gain: GainNode } | undefined;
let pace = 0;
/** The wheels of SORO, from 0 (stands still) to 1. */
export function drive(next: number): void {
  if (Math.abs(next - pace) < 0.04 && (next > 0 || pace === 0)) return;
  pace = next;
  const desk = open();
  if (!desk) return;
  if (!motor) {
    const wave = desk.context.createOscillator();
    wave.type = 'sawtooth';
    const soft = desk.context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 520;
    const gain = desk.context.createGain();
    gain.gain.value = 0;
    wave.connect(soft).connect(gain).connect(desk.out);
    wave.start();
    motor = { wave, gain };
  }
  const now = desk.context.currentTime;
  motor.wave.frequency.setTargetAtTime(62 + pace * 88, now, 0.07);
  motor.gain.gain.setTargetAtTime(pace * 0.13, now, 0.06);
}

let room: GainNode | undefined;
let silent = false;
let hush = () => {};
/** Without electricity no fan turns and no water runs. */
export function stopRoom(value: boolean): void {
  silent = value;
  hush();
}
/** Quiet water and fans behind everything, with a bubble now and then. */
export function startRoom(): void {
  const desk = open();
  if (!desk || room) return;
  room = desk.context.createGain();
  room.gain.value = 0;
  room.connect(desk.out);
  for (const [type, frequency, volume] of [['lowpass', 170, 0.5], ['bandpass', 620, 0.05]] as const) {
    const source = desk.context.createBufferSource();
    source.buffer = desk.noise;
    source.loop = true;
    const filter = desk.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = desk.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(room);
    source.start();
  }
  hush = () => room!.gain.setTargetAtTime(document.hidden || silent ? 0 : 0.22, desk.context.currentTime, 0.5);
  document.addEventListener('visibilitychange', hush);
  hush();
  const gurgle = () => {
    const current = document.hidden || silent ? undefined : open();
    if (current) for (let index = 0; index < 1 + Math.random() * 3; index++) bubble(current, 260 + Math.random() * 380, index * 0.11, 0.045);
    setTimeout(gurgle, 2500 + Math.random() * 5000);
  };
  setTimeout(gurgle, 2000);
}
