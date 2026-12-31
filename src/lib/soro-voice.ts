/**
 * The voice of SORO and the sounds of what he does. Everything is synthesized, so there is nothing to download.
 * He speaks his own robot language: one sound for every syllable of the line on the screen, with its real vowels,
 * so a long sentence sounds long, and "Boing!" does not sound like "Phew!".
 */
import { getAudio } from './robot-sound';

export type Sound =
  | 'roll' | 'brake' | 'crouch' | 'jump' | 'land' | 'boing' | 'spin' | 'strain' | 'push' | 'ding' | 'gem' | 'pop' | 'fanfare' | 'sigh' | 'yes' | 'bat' | 'drone';

/** Where the sounds go: the speakers, or a recording in a test. */
export interface Desk {
  ctx: BaseAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
}

export function createDesk(ctx: BaseAudioContext): Desk {
  const out = ctx.createGain();
  out.gain.value = 0.3;
  // Holds back the peaks when he speaks and jumps at the same time.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.ratio.value = 6;
  out.connect(limiter).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return { ctx, out, noise };
}

/** A gain that opens quickly, stays open for a part of the time (`hold`), and closes softly. Without a hold it sounds struck, like a bell. */
function envelope({ ctx, out }: Desk, start: number, length: number, volume: number, attack = 0.01, hold = 0) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.setValueAtTime(volume, start + Math.max(attack, length * hold));
  gain.gain.exponentialRampToValueAtTime(hold ? volume * 0.05 : 0.0001, start + length);
  if (hold) gain.gain.linearRampToValueAtTime(0, start + length + 0.015);
  gain.connect(out);
  return gain;
}

/** A tone that slides through the given pitches. */
function slide(desk: Desk, type: OscillatorType, pitches: number[], start: number, length: number, volume: number, wobble?: { rate: number; depth: number }, hold = type === 'sine' ? 0 : 0.6) {
  const { ctx } = desk;
  const source = ctx.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(pitches[0]!, start);
  pitches.slice(1).forEach((pitch, index) => source.frequency.exponentialRampToValueAtTime(pitch, start + (length * (index + 1)) / (pitches.length - 1)));
  if (wobble) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = wobble.rate;
    depth.gain.setValueAtTime(wobble.depth, start);
    depth.gain.linearRampToValueAtTime(0, start + length);
    lfo.connect(depth).connect(source.frequency);
    lfo.start(start);
    lfo.stop(start + length);
  }
  source.connect(envelope(desk, start, length, volume, 0.01, hold));
  source.start(start);
  source.stop(start + length + 0.02);
}

/** Air: a hiss that sweeps from one height to another. */
function air(desk: Desk, from: number, to: number, start: number, length: number, volume: number, sharp = 1, attack = 0.01) {
  const { ctx, noise } = desk;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  source.buffer = noise;
  source.loop = true;
  filter.type = 'bandpass';
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  source.connect(filter).connect(envelope(desk, start, length, volume, attack));
  source.start(start, Math.random() * 0.4);
  source.stop(start + length + 0.02);
}

const sounds: Record<Sound, (desk: Desk, at: number) => void> = {
  // His motor starts, and he races in.
  roll(desk, at) {
    slide(desk, 'sawtooth', [70, 150, 130], at, 0.6, 0.3, { rate: 28, depth: 14 });
    air(desk, 260, 700, at, 0.6, 0.7, 0.8, 0.12);
  },
  brake: (desk, at) => slide(desk, 'triangle', [1500, 1850, 1250], at, 0.2, 0.28, { rate: 38, depth: 130 }),
  // A small servo folds him up.
  crouch: (desk, at) => slide(desk, 'square', [360, 170], at, 0.17, 0.16),
  jump(desk, at) {
    slide(desk, 'triangle', [240, 880], at, 0.26, 0.42);
    air(desk, 500, 2600, at, 0.3, 0.22, 1.2, 0.06);
  },
  land(desk, at) {
    slide(desk, 'sine', [170, 52], at, 0.2, 0.95);
    air(desk, 900, 250, at, 0.12, 0.4);
  },
  // Metal wheels on a springy button.
  boing(desk, at) {
    slide(desk, 'triangle', [330, 190], at, 0.55, 0.55, { rate: 17, depth: 110 }, 0.15);
    slide(desk, 'sine', [150, 60], at, 0.14, 0.8);
  },
  spin(desk, at) {
    air(desk, 400, 2200, at, 0.24, 0.9, 2, 0.09);
    air(desk, 2200, 500, at + 0.2, 0.26, 0.7, 2, 0.05);
  },
  strain: (desk, at) => slide(desk, 'sawtooth', [95, 165], at, 0.36, 0.3, { rate: 21, depth: 12 }),
  push(desk, at) {
    slide(desk, 'sine', [210, 70], at, 0.16, 0.95);
    slide(desk, 'square', [620, 240], at, 0.05, 0.16);
    air(desk, 1800, 700, at, 0.07, 0.45);
  },
  ding(desk, at) {
    slide(desk, 'sine', [1175, 1175], at, 0.16, 0.3);
    slide(desk, 'sine', [1568, 1568], at + 0.11, 0.3, 0.3);
  },
  gem: (desk, at) => [1568, 1976, 2349, 3136].forEach((pitch, index) => slide(desk, 'sine', [pitch, pitch], at + index * 0.065, 0.42, 0.2)),
  // Two paper poppers.
  pop: (desk, at) =>
    [0, 0.13].forEach((delay) => {
      slide(desk, 'sine', [380, 900], at + delay, 0.06, 0.45);
      air(desk, 3200, 1200, at + delay, 0.22, 0.3, 0.7);
    }),
  fanfare(desk, at) {
    [523, 659, 784].forEach((pitch, index) => slide(desk, 'triangle', [pitch, pitch], at + index * 0.1, 0.16, 0.42));
    [523, 659, 784, 1047].forEach((pitch) => slide(desk, 'triangle', [pitch, pitch], at + 0.32, 0.75, 0.24));
  },
  // A wooden bat meets the ball.
  bat(desk, at) {
    slide(desk, 'sine', [950, 420], at, 0.09, 0.8);
    air(desk, 2400, 900, at, 0.05, 0.5);
  },
  // Four rotors in the air.
  drone: (desk, at) => slide(desk, 'sawtooth', [165, 225, 200], at, 1.1, 0.13, { rate: 34, depth: 16 }),
  // Steam leaves the valve.
  sigh: (desk, at) => air(desk, 2400, 600, at, 0.6, 0.6, 0.8, 0.08),
  yes(desk, at) {
    slide(desk, 'triangle', [659, 659], at, 0.09, 0.4);
    slide(desk, 'triangle', [988, 1047], at + 0.09, 0.26, 0.45);
  },
};

/** The two loudest bands of each vowel. They are what makes an "a" different from an "o". */
const vowels: Record<string, [number, number]> = { a: [820, 1350], e: [520, 1950], i: [330, 2350], o: [500, 950], u: [350, 850], y: [330, 2250] };
/** How high he speaks, how fast, and how far the pitch travels over a sentence. */
const tempers: Record<string, { pitch: number; pace: number; travel: number }> = {
  ready: { pitch: 300, pace: 0.105, travel: 1.12 },
  thinking: { pitch: 270, pace: 0.125, travel: 1.25 },
  happy: { pitch: 340, pace: 0.095, travel: 1.2 },
  proud: { pitch: 370, pace: 0.095, travel: 1.35 },
  effort: { pitch: 210, pace: 0.2, travel: 1.3 },
  oops: { pitch: 255, pace: 0.135, travel: 0.72 },
};

/** Speaks a line, and returns how long it takes in seconds. */
export function speakOn(desk: Desk, text: string, mood: string, at: number): number {
  const { ctx } = desk;
  const { pitch, pace, travel } = tempers[mood] ?? tempers.ready!;
  // "Chapter 2" is read as a short beep for the number. An "e" at the end of a longer word is silent.
  const words = text.toLowerCase().match(/[a-z’']+|\d+|[.,!?]/g) ?? [];
  const syllables: { vowel: string; hard: boolean; gap: number }[] = [];
  let gap = 0;
  for (const word of words) {
    if (/[.,!?]/.test(word)) {
      gap = 0.13;
      continue;
    }
    const parts = /\d/.test(word) ? ['u'] : (word.replace(/(..)e$/, '$1').match(/[^aeiouy]*[aeiouy]+/g) ?? ['e']);
    parts.forEach((part, index) => {
      syllables.push({ vowel: part.match(/[aeiouy]/)?.[0] ?? 'e', hard: /[bcdgkpqt]/.test(part), gap: index ? 0 : gap });
      gap = 0.035;
    });
  }

  let time = at;
  syllables.forEach(({ vowel, hard, gap: before }, index) => {
    time += before;
    const far = syllables.length > 1 ? index / (syllables.length - 1) : 1;
    const lilt = 1 + Math.sin(index * 2.3 + text.length) * 0.09;
    const height = pitch * travel ** far * lilt;
    const length = pace * (index === syllables.length - 1 ? 1.7 : 1.15);

    // A buzzing throat, shaped by a mouth with two bands.
    const throat = ctx.createOscillator();
    throat.type = 'sawtooth';
    throat.frequency.setValueAtTime(height * 0.94, time);
    throat.frequency.exponentialRampToValueAtTime(height * 1.05, time + length * 0.4);
    throat.frequency.exponentialRampToValueAtTime(height * (travel < 1 ? 0.85 : 1), time + length);
    const voice = envelope(desk, time, length, 0.8, 0.014, 0.6);
    vowels[vowel]!.forEach((band, layer) => {
      const mouth = ctx.createBiquadFilter();
      mouth.type = 'bandpass';
      mouth.frequency.value = band;
      mouth.Q.value = layer ? 7 : 4;
      const share = ctx.createGain();
      share.gain.value = layer ? 0.9 : 1.2;
      throat.connect(mouth).connect(share).connect(voice);
    });
    throat.start(time);
    throat.stop(time + length + 0.02);
    // The little chirp on top makes it a robot.
    slide(desk, 'square', [height * 2, height * 2.1], time, length * 0.7, 0.035);
    if (hard) air(desk, 2600, 1500, time - 0.004 > 0 ? time - 0.004 : 0, 0.03, 0.22, 0.8, 0.004);
    time += pace;
  });
  return time - at;
}

let desk: Desk | undefined;
let busyUntil = 0;

function open(): Desk | undefined {
  const ctx = getAudio();
  if (!ctx) return;
  if (desk?.ctx !== ctx) desk = createDesk(ctx);
  return desk;
}

/** Plays a sound after `delay` seconds. Silent while the reader has the sound off. */
export function sfx(name: Sound, delay = 0): void {
  const now = open();
  if (now) sounds[name](now, now.ctx.currentTime + delay + 0.01);
}

/** Speaks a line. He never talks over himself. */
export function say(text: string, mood: string): void {
  const now = open();
  if (!now || now.ctx.currentTime < busyUntil) return;
  const start = now.ctx.currentTime + 0.05;
  busyUntil = start + speakOn(now, text, mood, start);
}

/** For the sound test. */
export const soundNames = Object.keys(sounds) as Sound[];
export const playOn = (target: Desk, name: Sound, at: number) => sounds[name](target, at);
