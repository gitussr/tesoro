/** The large components on the open parts of the board. Every one can be tapped and says what it does. */
import { BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry } from 'three';
import { buildBlades } from './fan-blades';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Name and purpose of everything in the cabinet that is not a station. */
export const about = {
  gpu: ['Graphics card', 'It does thousands of small sums at once. AI models run here.'],
  ram: ['RAM', 'Fast memory for what the computer works on right now.'],
  psu: ['Power supply', 'It feeds every part with electricity.'],
  ssd: ['M.2 drives', 'They keep files, also when the power is off.'],
  drives: ['Hard drives', 'Lots of room for big data, but slower.'],
  wifi: ['Wi-Fi card', 'It connects the computer to the internet.'],
  sound: ['Sound chip', 'It turns numbers into sound.'],
  pump: ['Pump', 'It pushes the coolant through all the pipes.'],
  slots: ['Expansion slots', 'Free places for more cards.'],
  tank: ['Coolant tank', 'It fills up with every job you solve.'],
  radiator: ['Radiator', 'Its fans blow the heat out of the coolant.'],
  pipe: ['Coolant pipe', 'Cool water runs through it and carries heat away from the processor.'],
  processor: ['Processor', 'The brain. Every answer is built here.'],
} as const;
export type PartId = keyof typeof about;
/** The units on the edge, in the order of the jobs. */
export const units = ['Case fan', 'Capacitors', 'Tower cooler', 'Coils', 'Power stage', 'Twin-fan cooler', 'Clock battery', 'Chipset'];

const skins = {
  dark: new MeshStandardMaterial({ color: '#1b2738', roughness: 0.42, metalness: 0.35 }),
  steel: new MeshStandardMaterial({ color: '#d5dde6', roughness: 0.24, metalness: 0.92 }),
  white: new MeshStandardMaterial({ color: '#f2f6ff', roughness: 0.38 }),
  blue: new MeshStandardMaterial({ color: '#2456d4', roughness: 0.32, metalness: 0.25 }),
  green: new MeshStandardMaterial({ color: '#23b26a', roughness: 0.4, metalness: 0.1 }),
  gold: new MeshStandardMaterial({ color: '#f6bb46', roughness: 0.28, metalness: 0.85 }),
  light: new MeshBasicMaterial({ color: '#2fb6ff', toneMapped: false }),
};
type Skin = keyof typeof skins;

class Part {
  readonly group = new Group();
  private readonly pieces = new Map<Skin, BufferGeometry[]>();
  constructor(id: PartId, x: number, z: number, turn = 0) {
    this.group.position.set(x, 0, z);
    this.group.rotation.y = turn;
    this.group.userData.part = id;
  }
  add(skin: Skin, geometry: BufferGeometry, x = 0, y = 0, z = 0) {
    this.pieces.set(skin, [...(this.pieces.get(skin) ?? []), geometry.translate(x, y, z)]);
  }
  box(skin: Skin, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    this.add(skin, new BoxGeometry(w, h, d), x, y, z);
  }
  /** A round piece that points up, or to the front. */
  round(skin: Skin, radius: number, length: number, x: number, y: number, z: number, front = false) {
    const piece = new CylinderGeometry(radius, radius, length, 28);
    this.add(skin, front ? piece.rotateX(Math.PI / 2) : piece, x, y, z);
  }
  ring(skin: Skin, radius: number, thick: number, x: number, y: number, z: number, front = false) {
    const piece = new TorusGeometry(radius, thick, 8, 40);
    this.add(skin, front ? piece : piece.rotateX(Math.PI / 2), x, y, z);
  }
  /** Printed text, on the front or on top. */
  text(value: string, w: number, h: number, x: number, y: number, z: number, top = false, color = '#ffffff') {
    const canvas = document.createElement('canvas');
    canvas.height = 128;
    canvas.width = Math.round((128 * w) / h);
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = color;
    pen.font = '800 92px "Inter Variable", sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(value, canvas.width / 2, 68, canvas.width);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const plane = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    if (top) plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, y, z);
    this.group.add(plane);
  }
  build() {
    for (const [skin, list] of this.pieces) {
      const mesh = new Mesh(mergeGeometries(list), skins[skin]);
      mesh.castShadow = mesh.receiveShadow = skin !== 'light';
      this.group.add(mesh);
    }
    return this.group;
  }
}

/** The blades of all fans on these parts. */
const turning: { blades: Group; part: PartId; pace: number }[] = [];
let turned = 0;
/** Fans of a broken part run down and stand still. */
export function turnFans(time: number, broken: (part: PartId) => boolean) {
  const delta = Math.min(0.1, Math.max(0, time - turned));
  turned = time;
  for (const fan of turning) {
    fan.pace += ((broken(fan.part) ? 0 : 1) - fan.pace) * Math.min(1, delta * 2.4);
    fan.blades.rotation.z -= delta * 0.5 * fan.pace;
  }
}

/** A fan with a lit rim. */
function fan(part: Part, radius: number, x: number, y: number, z: number, front: boolean) {
  part.round('dark', radius, 0.1, x, y, z, front);
  const out = (amount: number): [number, number, number] => (front ? [x, y, z + amount] : [x, y + amount, z]);
  part.ring('light', radius * 0.98, 0.045, ...out(0.07), front);
  const holder = new Group();
  holder.position.set(...out(0.13));
  if (!front) holder.rotation.x = -Math.PI / 2;
  const blades = buildBlades(radius * 0.94, 0.55);
  holder.add(blades);
  part.group.add(holder);
  blades.rotation.z = -turning.length;
  turning.push({ blades, part: part.group.userData.part, pace: 1 });
}

export function buildParts(): Group {
  const all = new Group();

  // The graphics card stands on its long edge in a slot, and shows its three fans.
  const gpu = new Part('gpu', -12.5, 3.3, 0.62);
  gpu.box('dark', 6.4, 0.3, 0.7, 0, 0.15);
  gpu.box('gold', 5.4, 0.2, 0.12, 0, 0.38);
  gpu.box('dark', 6.6, 2.7, 0.14, 0, 1.85, -0.4);
  gpu.box('white', 6.6, 2.6, 0.62, 0, 1.85, 0);
  gpu.box('dark', 6.2, 2.2, 0.1, 0, 1.85, 0.3);
  for (const x of [-2.08, 0, 2.08]) fan(gpu, 0.94, x, 1.85, 0.38, true);
  gpu.box('light', 6.5, 0.07, 0.5, 0, 3.18, 0);
  gpu.box('blue', 6.6, 0.32, 0.62, 0, 3.36, 0);
  gpu.text('TESORO  AI  24 GB', 4.2, 0.3, 0, 3.36, 0.32);
  gpu.box('steel', 0.1, 3.1, 1, -3.4, 1.75, 0);
  gpu.box('dark', 0.9, 0.34, 0.4, 2.4, 3.68, 0);
  all.add(gpu.build());

  // The power supply, with its fan on top.
  const psu = new Part('psu', 13.9, -2.2, -0.5);
  psu.group.scale.setScalar(0.72);
  psu.box('dark', 4.4, 2.6, 3.8, 0, 1.4);
  psu.box('steel', 4.5, 0.08, 3.9, 0, 0.12);
  fan(psu, 1.5, 0, 2.74, 0, false);
  for (let index = 0; index < 4; index++) psu.ring('steel', 0.4 + index * 0.35, 0.025, 0, 2.98, 0);
  psu.box('steel', 3.1, 0.05, 0.06, 0, 2.98, 0);
  psu.box('steel', 0.06, 0.05, 3.1, 0, 2.98, 0);
  psu.box('blue', 4.42, 0.9, 3.82, 0, 1.7);
  psu.text('850 W', 2, 0.7, -0.9, 1.7, 1.92);
  for (let index = 0; index < 3; index++) psu.box('white', 0.46, 0.34, 0.12, 0.6 + index * 0.6, 0.7, 1.92);
  psu.box('light', 4.42, 0.06, 3.82, 0, 2.2);
  all.add(psu.build());

  // Four sticks of memory, as one knows them: a thin board with black chips and golden contacts, upright in a slot with clips.
  const ram = new Part('ram', 11.3, 2.6, -0.5);
  ram.group.scale.setScalar(0.68);
  ram.box('dark', 5.7, 0.06, 5.2, 0, 0.04);
  for (let index = 0; index < 4; index++) {
    const z = (index - 1.5) * 1.3;
    // The slot, open at the top, and its two clips.
    for (const side of [-1, 1]) {
      ram.box('dark', 5.2, 0.34, 0.12, 0, 0.22, z + side * 0.13);
      ram.box('white', 0.24, 0.95, 0.3, side * 2.6, 0.52, z);
      ram.box('white', 0.36, 0.14, 0.34, side * 2.66, 1.02, z);
    }
    // The board, with the gap between its contacts that lets it fit only one way.
    ram.box('green', 4.8, 1.5, 0.09, 0, 1.36, z);
    ram.box('green', 2.7, 0.24, 0.09, -1.05, 0.5, z);
    ram.box('green', 1.9, 0.24, 0.09, 1.45, 0.5, z);
    for (let pin = 0; pin < 30; pin++) {
      const x = -2.3 + pin * 0.159;
      if (Math.abs(x - 0.4) > 0.13) for (const side of [-1, 1]) ram.box('gold', 0.095, 0.27, 0.02, x, 0.54, z + side * 0.052);
    }
    for (const side of [-1, 1]) {
      for (let chip = 0; chip < 8; chip++) ram.box('dark', 0.44, 0.74, 0.1, -2.05 + chip * 0.586, 1.32, z + side * 0.09);
    }
    ram.box('white', 1.7, 0.42, 0.02, 0, 1.38, z + 0.15);
    ram.text('RAM 8 GB', 1.5, 0.32, 0, 1.38, z + 0.165, false, '#153a9e');
  }
  all.add(ram.build());

  // Two flat drives under ribbed coolers.
  const ssd = new Part('ssd', -13.4, -4.4, 0.5);
  for (const z of [-0.65, 0.65]) {
    ssd.box('blue', 3.5, 0.12, 0.95, 0, 0.2, z);
    ssd.box('dark', 0.36, 0.34, 1.05, -1.8, 0.2, z);
    for (let index = 0; index < 11; index++) ssd.box('steel', 0.12, 0.34, 0.9, -1.35 + index * 0.27, 0.42, z);
    ssd.round('gold', 0.12, 0.1, 1.68, 0.3, z);
  }
  ssd.text('2 TB', 1.1, 0.5, 0, 0.03, 1.5, true);
  all.add(ssd.build());

  // A cage with three hard drives.
  const drives = new Part('drives', -13, 9, 0.7);
  for (const x of [-1.6, 1.6]) drives.box('steel', 0.1, 2.9, 2.9, x, 1.5);
  for (let index = 0; index < 3; index++) {
    const y = 0.62 + index * 0.9;
    drives.box('dark', 3, 0.62, 2.7, 0, y);
    drives.box('blue', 2.9, 0.5, 0.06, 0, y, 1.38);
    drives.text('8 TB', 0.9, 0.36, -0.8, y, 1.42);
    drives.box('light', 0.16, 0.16, 0.06, 1.15, y, 1.4);
  }
  drives.round('steel', 1.05, 0.05, 0, 2.76, 0.1);
  drives.round('dark', 0.28, 0.08, 0, 2.79, 0.1);
  all.add(drives.build());

  // The card with two antennas.
  const wifi = new Part('wifi', 13.2, 9.4, -0.7);
  wifi.box('dark', 2.8, 0.26, 0.5, 0, 0.13);
  wifi.box('blue', 2.6, 1.4, 0.12, 0, 0.95);
  wifi.box('steel', 1.1, 0.8, 0.16, -0.4, 1, 0.12);
  wifi.text('Wi-Fi', 0.9, 0.36, -0.4, 1, 0.22, false, '#153a9e');
  for (const x of [0.65, 1.15]) {
    wifi.round('gold', 0.12, 0.3, x, 1.75, 0);
    wifi.round('dark', 0.09, 2.3, x, 2.95, 0);
    wifi.round('light', 0.1, 0.1, x, 4.12, 0);
  }
  all.add(wifi.build());

  const sound = new Part('sound', -8.6, 8.2, 0.3);
  sound.box('dark', 1.5, 0.3, 1.5, 0, 0.17);
  for (const side of [-1, 1]) for (let index = 0; index < 6; index++) {
    sound.box('steel', 0.1, 0.08, 0.3, -0.6 + index * 0.24, 0.08, side * 0.85);
    sound.box('steel', 0.3, 0.08, 0.1, side * 0.85, 0.08, -0.6 + index * 0.24);
  }
  sound.text('AUDIO', 1.1, 0.36, 0, 0.33, 0, true);
  for (let index = 0; index < 4; index++) {
    sound.round('gold', 0.24, 0.62, 1.5 + (index % 2) * 0.62, 0.33, (index < 2 ? -1 : 1) * 0.36);
    sound.round('steel', 0.2, 0.04, 1.5 + (index % 2) * 0.62, 0.66, (index < 2 ? -1 : 1) * 0.36);
  }
  all.add(sound.build());

  // The pump with a lit window and a pressure gauge.
  const pump = new Part('pump', 9.2, 8.2, -0.3);
  pump.box('dark', 2.3, 0.4, 2, 0, 0.2);
  pump.round('blue', 0.85, 0.9, -0.1, 0.8, 0);
  pump.ring('light', 0.86, 0.06, -0.1, 1.27, 0);
  pump.round('steel', 0.6, 0.16, -0.1, 1.32, 0);
  for (const side of [-1, 1]) {
    pump.round('steel', 0.26, 0.5, side * 0.6, 0.62, 0.95, true);
    pump.round('light', 0.17, 0.1, side * 0.6, 0.62, 1.22, true);
  }
  pump.text('PUMP', 0.9, 0.34, -0.1, 1.41, 0, true, '#153a9e');
  all.add(pump.build());

  // Empty slots along the front of the board.
  const slots = new Part('slots', 0, 9.6);
  for (let index = 0; index < 3; index++) {
    const z = index * 1.05;
    slots.box('white', 7 - index, 0.36, 0.42, 0, 0.18, z);
    slots.box('dark', 6.7 - index, 0.04, 0.12, 0, 0.37, z);
    slots.box('gold', 6.6 - index, 0.05, 0.05, 0, 0.36, z + 0.13);
    slots.box('blue', 0.4, 0.5, 0.5, (7 - index) / 2 + 0.2, 0.25, z);
  }
  all.add(slots.build());
  return all;
}
