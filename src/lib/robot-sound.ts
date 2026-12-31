/**
 * The robot's voice: short synthesized chirps, so there are no audio files to download.
 * Browsers allow sound only after a tap or key press, so call `unlock` from one.
 */
import type { Mood } from './robot';

type Note = [frequency: number, length: number, glideTo?: number];

const voices: Record<Mood, Note[]> = {
  curious: [[440, 0.09], [523, 0.16, 784]],
  focused: [[392, 0.06], [392, 0.06], [494, 0.1]],
  thinking: [[330, 0.16, 392], [392, 0.2, 311]],
  talking: [[523, 0.05], [659, 0.05], [494, 0.05], [698, 0.05], [587, 0.05], [784, 0.09]],
  excited: [[523, 0.06], [659, 0.06], [784, 0.06], [988, 0.18, 1175]],
  happy: [[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.28]],
  hopeful: [[494, 0.12], [587, 0.12], [698, 0.24, 880]],
  oops: [[466, 0.14, 415], [392, 0.14, 349], [330, 0.3, 233]],
};

let context: AudioContext | undefined;
let output: GainNode | undefined;
/** Not `context.state`, which still says "suspended" during the tap that starts it. */
let on = false;

const KEY = 'tesoro-sound';
/** On unless the visitor turned it off. Kept here too, because storage can be blocked. */
let wanted: boolean | undefined;

export function isSoundOn(): boolean {
  if (wanted === undefined) {
    try {
      wanted = localStorage.getItem(KEY) !== 'off';
    } catch {
      wanted = true;
    }
  }
  return wanted;
}

/** Call it from a tap, because turning sound on starts the audio. */
export function setSound(value: boolean): void {
  wanted = value;
  if (value) unlock();
  else silence();
  try {
    localStorage.setItem(KEY, value ? 'on' : 'off');
  } catch {
    // The choice holds until the page is closed.
  }
}

/** Starts the audio. Does nothing where the browser has none. */
export function unlock(): void {
  try {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = 0.16;
      // Takes the harsh edge off the square waves.
      const soften = context.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 2400;
      output.connect(soften).connect(context.destination);
    }
    void context.resume();
    on = true;
  } catch {
    // The robot stays silent.
  }
}

/** Starts the audio without a tap, where the browser allows it: usually after a tap on an earlier page of this site. */
export async function unlockEarly(): Promise<void> {
  if (on || !isSoundOn()) return;
  try {
    const probe = new AudioContext();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const allowed = probe.state === 'running';
    void probe.close();
    if (allowed && isSoundOn()) unlock();
  } catch {
    // It starts with the first tap instead.
  }
}

function silence(): void {
  on = false;
  void context?.suspend();
}

function tone([from, length, to = from]: Note, start: number, type: OscillatorType, volume: number) {
  const oscillator = context!.createOscillator();
  const envelope = context!.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(volume, start + 0.012);
  envelope.gain.setValueAtTime(volume, start + length * 0.6);
  envelope.gain.linearRampToValueAtTime(0, start + length);
  oscillator.connect(envelope).connect(output!);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

const ready = () => on;
/** The running audio, for other sounds. Nothing while the sound is off. */
export const getAudio = (): AudioContext | undefined => (on ? context : undefined);

/** The mood, after `delay` seconds. */
export function speak(mood: Mood, delay = 0): void {
  if (!ready()) return;
  let start = context!.currentTime + delay;
  for (const note of voices[mood]) {
    tone(note, start, 'square', 0.45);
    start += note[1] + 0.02;
  }
}

/** What each of the nine phase robots sounds like: its wave, loudness and notes. A length alone is a pause. */
const characters: { wave: OscillatorType; volume: number; notes: (Note | number)[] }[] = [
  // 1. Types on its keyboard, then the program runs.
  { wave: 'square', volume: 0.4, notes: [[900, 0.025], 0.05, [760, 0.025], 0.04, [980, 0.025], 0.07, [820, 0.025], 0.08, [1047, 0.16]] },
  // 2. Adds up on its keys and gets a neat result.
  { wave: 'triangle', volume: 1, notes: [[697, 0.07], [852, 0.07], [770, 0.07], 0.06, [1209, 0.07], [1209, 0.2]] },
  // 3. Signals ripple softly through its network.
  { wave: 'sine', volume: 1.2, notes: [[392, 0.13, 440], [587, 0.13, 659], [880, 0.13, 988], [659, 0.13, 587], [1175, 0.35, 1319]] },
  // 4. Never stops talking.
  { wave: 'sawtooth', volume: 0.45, notes: [[260, 0.08, 390], [340, 0.06, 240], [300, 0.1, 460], 0.04, [420, 0.07, 280], [250, 0.09, 380], [360, 0.18, 210]] },
  // 5. Three knocks and a twist of the wrench.
  { wave: 'square', volume: 0.7, notes: [[210, 0.05, 90], 0.1, [210, 0.05, 90], 0.1, [240, 0.05, 100], 0.08, [500, 0.05], [560, 0.05], [630, 0.05], [710, 0.05]] },
  // 6. Throws three jobs in the air and catches them.
  { wave: 'triangle', volume: 1, notes: [[300, 0.12, 900], [380, 0.12, 1060], [460, 0.12, 1260], 0.05, [900, 0.07, 500], [700, 0.07, 400]] },
  // 7. A low hum and busy data.
  { wave: 'square', volume: 0.45, notes: [[98, 0.2], [1319, 0.03], [988, 0.03], [1319, 0.03], [98, 0.12], [988, 0.03], [1568, 0.03], [98, 0.22]] },
  // 8. Scans you from side to side, then lets you in.
  { wave: 'sine', volume: 1.2, notes: [[350, 0.24, 1100], [1100, 0.24, 350], 0.05, [784, 0.08], [1175, 0.2]] },
  // 9. Three, two, one, lift-off.
  { wave: 'sawtooth', volume: 0.5, notes: [[330, 0.07], 0.09, [330, 0.07], 0.09, [330, 0.07], 0.09, [90, 0.75, 1300]] },
];

let quietUntil = 0;

/** The voice of one phase robot. It finishes before another one starts, so they never talk at once. */
export function voice(phase: number): void {
  const character = characters[phase - 1];
  if (!ready() || !character || context!.currentTime < quietUntil) return;
  let start = context!.currentTime;
  for (const note of character.notes) {
    if (typeof note === 'number') {
      start += note;
      continue;
    }
    tone(note, start, character.wave, character.volume);
    start += note[1] + 0.012;
  }
  quietUntil = start;
}

/** The motor, for one trip between two stops. */
export function roll(length: number): void {
  if (!ready()) return;
  const now = context!.currentTime;
  tone([110, length / 2, 185], now, 'triangle', 0.5);
  tone([185, length / 2, 105], now + length / 2, 'triangle', 0.5);
}

/** A key going down. */
export function click(): void {
  if (ready()) tone([240, 0.05, 120], context!.currentTime, 'triangle', 0.9);
}

/** A level is cleared. */
export function chime(): void {
  if (!ready()) return;
  const now = context!.currentTime;
  [523, 659, 784, 1047, 1319].forEach((note, index) => tone([note, index === 4 ? 0.45 : 0.14], now + index * 0.09, 'triangle', 0.8));
}

/** A token is collected. The notes climb while the reader keeps collecting. */
export function blip(count: number): void {
  if (!ready()) return;
  const scale = [523, 587, 659, 784, 880, 1047];
  const note = scale[(count - 1) % scale.length]!;
  tone([note, 0.06], context!.currentTime, 'triangle', 0.8);
  tone([note * 1.5, 0.12], context!.currentTime + 0.06, 'triangle', 0.8);
}
