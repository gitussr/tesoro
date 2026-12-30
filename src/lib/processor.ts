/**
 * The processor, the heart of the board: a machined cooling frame with a port for every pipe, and in it the chip
 * as one knows it, with a green carrier, small capacitors and a lid of nickel. On top is a water block: cool water runs through
 * its copper fins under a clear cover. The radiators at the sides give the heat to the air, so no heatsink is needed here.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Shape,
  SRGBColorSpace, TorusGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Half the width of the frame. The pipes end here. */
export const RIM = 1.78;
/** The top of the lid, on which the water block stands. */
const LID = 0.62;
/** The top of the water block, on which a job is built. */
export const TOP = 1.08;
/** Where pipes come in, seen from the middle: the place and the direction. */
export type Port = { x: number; z: number; side: 'x' | 'z' };

const random = (seed: number) => Math.abs(Math.sin(seed * 91.7) * 43758.5453) % 1;

/** A square with rounded or cut corners. */
function outline<T extends Path>(path: T, half: number, corner: number, round: boolean): T {
  const [low, high] = [-half, half];
  path.moveTo(low + corner, low);
  for (const [cornerX, cornerY, toX, toY] of [[high, low, high, low + corner], [high, high, high - corner, high], [low, high, low, high - corner], [low, low, low + corner, low]] as const) {
    const [fromX, fromY] = [toX === cornerX ? cornerX - Math.sign(cornerX) * corner : cornerX, toX === cornerX ? cornerY : cornerY - Math.sign(cornerY) * corner];
    path.lineTo(fromX, fromY);
    if (round) path.quadraticCurveTo(cornerX, cornerY, toX, toY);
    else path.lineTo(toX, toY);
  }
  return path;
}
/** A plate that lies on `y`, with a bevel that catches the light. */
function plate(half: number, corner: number, y: number, high: number, { round = true, hole = 0, bevel = 0.025 } = {}) {
  const shape = outline(new Shape(), half - bevel, corner, round);
  if (hole) shape.holes.push(outline(new Path(), hole + bevel, corner * 0.6, round));
  return new ExtrudeGeometry(shape, { depth: high - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 })
    .rotateX(-Math.PI / 2).translate(0, y + bevel, 0);
}

function picture(size: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** The diamond with the T, and the name. */
function print(pen: CanvasRenderingContext2D, ink: string) {
  pen.fillStyle = ink;
  pen.strokeStyle = ink;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineWidth = 11;
  pen.lineJoin = 'round';
  pen.beginPath();
  for (const [x, y] of [[418, 150], [606, 150], [676, 236], [512, 432], [348, 236]] as const) pen.lineTo(x, y);
  pen.closePath();
  pen.stroke();
  pen.beginPath();
  for (const [x, y] of [[434, 206], [590, 206], [590, 244], [533, 244], [533, 346], [512, 372], [491, 346], [491, 244], [434, 244]] as const) pen.lineTo(x, y);
  pen.fill();
  pen.font = '800 150px "Inter Variable", sans-serif';
  pen.fillText('TESORO', 512, 560);
  pen.font = '700 74px "Inter Variable", sans-serif';
  pen.fillText('AI PROCESSOR', 512, 682);
}

let materials: ReturnType<typeof make> | undefined;
function make() {
  return {
    nickel: new MeshStandardMaterial({ color: '#b9c3cc', roughness: 0.42, metalness: 0.85 }),
    frame: new MeshStandardMaterial({ color: '#1c2836', roughness: 0.4, metalness: 0.75 }),
    carrier: new MeshStandardMaterial({
      map: picture(1024, (pen) => {
        pen.fillStyle = '#0f6a48';
        pen.fillRect(0, 0, 1024, 1024);
        // Fine tracks that leave the lid on all sides.
        pen.strokeStyle = '#1f9166';
        pen.lineWidth = 3;
        for (let side = 0; side < 4; side++) {
          pen.setTransform(1, 0, 0, 1, 512, 512);
          pen.rotate((side * Math.PI) / 2);
          for (let index = -21; index <= 21; index++) {
            pen.beginPath();
            pen.moveTo(index * 17, 330);
            pen.lineTo(index * 17, 410);
            pen.lineTo(index * 21, 450);
            pen.lineTo(index * 21, 512);
            pen.stroke();
          }
        }
        pen.setTransform(1, 0, 0, 1, 0, 0);
      }),
      roughness: 0.38,
      metalness: 0.1,
    }),
    copper: new MeshStandardMaterial({ color: '#d07a48', roughness: 0.34, metalness: 0.88 }),
    water: new MeshStandardMaterial({ color: '#1f8dff', emissive: '#0b63e6', emissiveIntensity: 0.75, roughness: 0.2 }),
    clear: new MeshStandardMaterial({ color: '#cfe8ff', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }),
    // The name, printed in white on the clear cover.
    name: new MeshBasicMaterial({ map: picture(1024, (pen) => {
      pen.scale(1.18, 1.18);
      pen.translate(-78, -10);
      print(pen, '#ffffff');
    }), transparent: true, depthWrite: false }),
    gold: new MeshStandardMaterial({ color: '#e8b451', roughness: 0.3, metalness: 0.9 }),
    ceramic: new MeshStandardMaterial({ color: '#b98d5f', roughness: 0.6 }),
    black: new MeshStandardMaterial({ color: '#10161e', roughness: 0.62, metalness: 0.2 }),
    light: new MeshBasicMaterial({ color: '#1c8dff' }),
  };
}

export function buildProcessor(ports: Port[]): Group {
  const skins = (materials ??= make());
  const group = new Group();
  group.name = 'Processor';
  const put = (skin: Material, list: BufferGeometry[]) => {
    const piece = new Mesh(mergeGeometries(list.map((item) => (item.index ? item.toNonIndexed() : item))), skin);
    piece.castShadow = piece.receiveShadow = skin !== skins.light;
    group.add(piece);
    return piece;
  };
  const [gold, ceramic, black, nickel, frame]: BufferGeometry[][] = [[], [], [], [], []];

  /* The frame: dark anodized metal with a bright inner edge and a line of light. */
  black!.push(plate(RIM + 0.12, 0.34, 0.01, 0.08));
  frame!.push(plate(RIM, 0.3, 0.08, 0.3, { hole: 1.36, bevel: 0.035 }));
  nickel!.push(plate(1.42, 0.12, 0.36, 0.05, { hole: 1.3, bevel: 0.012 }));
  put(skins.light, [plate(1.545, 0.24, 0.366, 0.022, { hole: 1.51, bevel: 0.004 })]);

  // One screw in every corner, with a hexagonal hole.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    nickel!.push(new CylinderGeometry(0.105, 0.115, 0.07, 24).translate(x * 1.6, 0.41, z * 1.6));
    black!.push(new CylinderGeometry(0.052, 0.052, 0.012, 6).translate(x * 1.6, 0.446, z * 1.6));
  }
  // A nut for every pipe: a flange on the frame, a hexagon and a ring.
  for (const { x, z, side } of ports) {
    const way = Math.sign(side === 'x' ? x : z);
    const nut = (radius: number, length: number, out: number, corners: number) => {
      const piece = new CylinderGeometry(radius, radius, length, corners).rotateX(Math.PI / 2);
      if (side === 'x') piece.rotateY(Math.PI / 2);
      return piece.translate(side === 'x' ? way * (RIM + out) : x, 0.165, side === 'z' ? way * (RIM + out) : z);
    };
    nickel!.push(nut(0.2, 0.05, 0.02, 28), nut(0.175, 0.17, 0.12, 6), nut(0.15, 0.08, 0.24, 28));
    gold!.push(nut(0.158, 0.025, 0.215, 28));
  }

  /* The chip: carrier, golden contacts, capacitors and the lid with its step. */
  black!.push(plate(1.35, 0.05, 0.08, 0.13));
  const carrier = plate(1.24, 0.03, 0.2, 0.09, { bevel: 0.01 });
  put(skins.carrier, [carrier.translate(0, 0, 0)]);
  const tracks = new Mesh(new PlaneGeometry(2.44, 2.44).rotateX(-Math.PI / 2).translate(0, 0.292, 0), skins.carrier);
  tracks.receiveShadow = true;
  group.add(tracks);
  for (let index = 0; index < 26; index++) {
    const at = -1.125 + index * 0.09;
    for (const side of [-1, 1]) {
      gold!.push(new BoxGeometry(0.052, 0.012, 0.09).translate(at, 0.297, side * 1.165), new BoxGeometry(0.09, 0.012, 0.052).translate(side * 1.165, 0.297, at));
    }
  }
  for (let index = 0; index < 11; index++) {
    const at = -0.8 + index * 0.16;
    for (const side of [-1, 1]) for (const [x, z, turned] of [[at, side * 1.06, false], [side * 1.06, at, true]] as const) {
      if (random(index + side * 7 + (turned ? 40 : 0)) < 0.2) continue;
      const [w, d] = turned ? [0.055, 0.1] : [0.1, 0.055];
      ceramic!.push(new BoxGeometry(w * 0.6 + (turned ? 0.022 : 0), 0.05, d * 0.6 + (turned ? 0 : 0.022)).translate(x, 0.32, z));
      for (const end of [-1, 1]) nickel!.push(new BoxGeometry(turned ? 0.056 : 0.026, 0.052, turned ? 0.026 : 0.056).translate(x + (turned ? 0 : end * 0.042), 0.32, z + (turned ? end * 0.042 : 0)));
    }
  }
  // The golden corner shows how the chip goes in.
  gold!.push(new CylinderGeometry(0.1, 0.1, 0.012, 3).rotateY(Math.PI / 4).translate(-1.08, 0.299, 1.08));

  nickel!.push(plate(0.98, 0.09, 0.29, 0.14, { bevel: 0.03 }), plate(0.88, 0.1, 0.42, LID - 0.425, { bevel: 0.045 }));

  /* The water block: a copper foot with fine fins, water between them, a clear cover and a steel bracket. */
  const foot = LID + 0.07;
  const copper: BufferGeometry[] = [plate(0.96, 0.08, LID - 0.01, 0.09, { bevel: 0.015 })];
  for (let index = 0; index < 31; index++) copper.push(new BoxGeometry(0.016, 0.2, 1.16).translate((index - 15) * 0.039, foot + 0.1, 0));
  put(skins.copper, copper);
  put(skins.water, [plate(0.78, 0.16, foot, 0.17, { bevel: 0.01 })]);
  const cover = put(skins.clear, [plate(0.93, 0.1, foot + 0.005, TOP - foot - 0.045, { bevel: 0.03 })]);
  cover.castShadow = cover.receiveShadow = false;
  cover.renderOrder = 2;
  nickel!.push(plate(0.97, 0.12, TOP - 0.06, 0.06, { hole: 0.76, bevel: 0.014 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) black!.push(new CylinderGeometry(0.045, 0.045, 0.012, 6).translate(x * 0.85, TOP + 0.002, z * 0.85));
  const name = new Mesh(new PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2).translate(0, TOP - 0.03, 0), skins.name);
  name.renderOrder = 3;
  group.add(name);
  // Four posts with springs press it onto the chip.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    nickel!.push(new CylinderGeometry(0.035, 0.035, 0.5, 14).translate(x * 1.1, 0.54, z * 1.1), new CylinderGeometry(0.085, 0.085, 0.06, 20).translate(x * 1.1, 0.8, z * 1.1));
    nickel!.push(new BoxGeometry(0.34, 0.045, 0.1).rotateY(x * z * Math.PI / 4).translate(x * 0.99, 0.72, z * 0.99));
    for (let ring = 0; ring < 5; ring++) nickel!.push(new TorusGeometry(0.062, 0.012, 6, 18).rotateX(Math.PI / 2).translate(x * 1.1, 0.42 + ring * 0.055, z * 1.1));
  }
  // A soft seam of light around the lid: the chip is working.
  put(skins.light, [new TorusGeometry(1, 0.012, 6, 4).rotateX(-Math.PI / 2).rotateY(Math.PI / 4).scale(1.43, 1, 1.43).translate(0, 0.3, 0)]);

  put(skins.black, black!);
  put(skins.frame, frame!);
  put(skins.nickel, nickel!);
  put(skins.gold, gold!);
  put(skins.ceramic, ceramic!);
  return group;
}
