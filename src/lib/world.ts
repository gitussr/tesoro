/**
 * The 3D world: floating islands that the reader drives across. Every stop is a real link, shown in
 * the card below the canvas when the robot reaches it. Loaded on demand, because Three.js is large.
 */
import {
  CanvasTexture, CircleGeometry, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshStandardMaterial,
  OctahedronGeometry, PCFShadowMap, PerspectiveCamera, Raycaster, SRGBColorSpace, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { buildBot, buildGem, type Bot } from './bots3d';
import { giveChores, takeTurns } from './chores';
import { buildBridge, buildCloud, buildIsland, buildMeadow, buildPad, buildPath, buildTree, type Nature } from './nature';
import { contactShadow, realistic } from './surfaces';
import { buildRobot, calmFace, faces, mesh, type Face } from './robot';

export interface Stop {
  id: string;
  /** Painted on the pad. */
  mark: string;
  title: string;
  /** Small line above the title. */
  label: string;
  href: string;
  action: string;
  color?: string;
  /** Stands on the island as a robot, not as a pad. */
  bot?: number;
}
export interface Island {
  color: string;
  stops: Stop[];
}
export interface WorldEvents {
  arrive(stop: Stop): void;
  leave(): void;
  collect(found: number, total: number): void;
  /** The reader has moved the view away from the robot, or it is back. */
  look(away: boolean): void;
}
export interface World {
  canvas: HTMLCanvasElement;
  /** Marks cleared stops, and puts the arrow above the next one. */
  update(done: Set<string>, place?: boolean): void;
  /** Drives to a stop by itself. */
  goTo(id: string): void;
  /** Closer, further away, or back to the robot. */
  zoom(way: -1 | 0 | 1): void;
}

interface Land { x: number; z: number; width: number; depth: number }
interface Placed { stop: Stop; x: number; z: number; land: number; group: Group; bot?: Bot; gem?: Mesh }

const COLUMNS = 4;
const GAP = 3;
const SPEED = 7;
const LANDING = 1.5;
/** The robot parks in front of a stop, so that it does not hide it. */
const FRONT = 1.5;
/** How close and how far the view can go. */
const [NEAREST, FURTHEST] = [0.42, 2.2];

function markTexture(text: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = new Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.62 ? '#1d2b45' : '#ffffff';
  pen.font = '800 84px "Plus Jakarta Sans Variable", sans-serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 64, 70);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Throws when the browser has no WebGL. */
export function createWorld(islands: Island[], events: WorldEvents): World {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 120);
  const sky = new HemisphereLight('#ffffff', '#8fa3c8', 2);
  const sun = new DirectionalLight('#ffffff', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, far: 90 });
  scene.add(sky, sun, sun.target);

  /* ---------- Land ---------- */

  const lands: Land[] = [];
  const bridges: Land[] = [];
  const stops: Placed[] = [];
  const tokens: Mesh[] = [];
  const nature: Nature[] = [];
  const gold = new MeshStandardMaterial({ color: '#ffb84d', emissive: '#ff9f1c', emissiveIntensity: 0.4, roughness: 0.3, flatShading: true });
  const addToken = (x: number, z: number) => {
    const token = mesh(new OctahedronGeometry(0.17), gold, x, 0.55, z);
    tokens.push(token);
    scene.add(token);
  };
  const grow = (item: Nature, x: number, z: number, size = 1) => {
    item.group.position.set(x, 0, z);
    item.group.scale.setScalar(size);
    nature.push(item);
    scene.add(item.group);
  };

  let edge = 0; // the far side of the land so far
  islands.forEach((island, index) => {
    const columns = Math.min(COLUMNS, island.stops.length);
    const rows = Math.ceil(island.stops.length / columns);
    const land: Land = { x: index % 2 ? 2.2 : 0, z: 0, width: Math.max(8, columns * GAP + 3), depth: Math.max(7, rows * GAP + 3.6) };
    if (index > 0) {
      const from = lands[index - 1]!;
      const bridge: Land = { x: (from.x + land.x) / 2, z: edge - 1.75, width: 1.9, depth: 3.5 };
      bridges.push(bridge);
      const walk = buildBridge(1.9, 3.9);
      walk.position.set(bridge.x, 0, bridge.z);
      scene.add(walk);
      addToken(bridge.x, bridge.z);
      edge -= 3.5;
    }
    land.z = edge - land.depth / 2;
    edge -= land.depth;
    lands.push(land);

    grow(buildIsland(land.width, land.depth, index + 1, island.color), land.x, land.z);

    // The stops wind from the front of the island to the back.
    island.stops.forEach((stop, number) => {
      const row = Math.floor(number / columns);
      const column = row % 2 ? columns - 1 - (number % columns) : number % columns;
      const x = land.x + (column - (columns - 1) / 2) * GAP;
      const z = land.z + ((rows - 1) / 2 - row) * GAP - 0.5;
      const group = new Group();
      group.position.set(x, 0, z);
      const placed: Placed = { stop, x, z, land: index, group };
      if (stop.bot) {
        placed.bot = buildBot(stop.bot);
        placed.bot.body.scale.setScalar(1.15);
        group.add(placed.bot.body);
      } else {
        const color = stop.color ?? '#ffffff';
        const pad = buildPad(color);
        // The number is painted on the stone.
        const sign = new Mesh(new CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: markTexture(stop.mark, color), transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
        sign.position.y = 0.172;
        sign.receiveShadow = true;
        pad.add(sign);
        placed.gem = buildGem();
        placed.gem.position.y = 1.1;
        placed.gem.castShadow = true;
        placed.gem.visible = false;
        group.add(pad, placed.gem);
      }
      const before = stops.at(-1);
      if (before?.land === index) {
        // A path from one stop to the next.
        const length = Math.hypot(x - before.x, z - before.z);
        const path = buildPath(length, number + index * 31);
        path.position.set((before.x + x) / 2, 0.012, (before.z + z) / 2);
        path.rotation.y = Math.atan2(x - before.x, z - before.z);
        scene.add(path);
      }
      if (before?.land === index) addToken((before.x + x) / 2, (before.z + z) / 2);
      stops.push(placed);
      scene.add(group);
    });
    const [halfWidth, halfDepth] = [land.width / 2 - 0.6, land.depth / 2 - 0.7];
    grow(buildTree(index * 4 + 1), land.x - halfWidth, land.z - halfDepth, 1.15);
    grow(buildTree(index * 4 + 2), land.x + halfWidth, land.z - halfDepth * 0.7);
    grow(buildTree(index * 4 + 3), land.x + halfWidth, land.z + halfDepth, 1.05);
    grow(buildTree(index * 4 + 4), land.x - halfWidth, land.z + halfDepth * 0.5, 0.85);
    // Nothing grows on the stones and the paths.
    const own = stops.filter((stop) => stop.land === index);
    const free = (x: number, z: number) =>
      own.every((stop, number) => {
        if (Math.hypot(stop.x - land.x - x, stop.z - land.z - z) < 1.15) return false;
        const next = own[number + 1];
        if (!next) return true;
        const [ax, az, bx, bz] = [stop.x - land.x, stop.z - land.z, next.x - land.x, next.z - land.z];
        const along = MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
        return Math.hypot(ax + (bx - ax) * along - x, az + (bz - az) * along - z) > 0.55;
      });
    grow(buildMeadow(land.width, land.depth, index + 11, free), land.x, land.z);
  });
  const totalTokens = tokens.length;

  const clouds = Array.from({ length: 4 + islands.length * 2 }, (_, index) => {
    const cloud = buildCloud(index + 1);
    cloud.scale.multiplyScalar(1.7);
    cloud.position.set((index % 2 ? 1 : -1) * (9 + ((index * 37) % 5)), -2.5 - ((index * 13) % 3), 3 - (index / (4 + islands.length * 2)) * (Math.abs(edge) + 6));
    scene.add(cloud);
    return cloud;
  });

  const arrow = mesh(new ConeGeometry(0.3, 0.55, 4).rotateX(Math.PI), new MeshStandardMaterial({ color: '#ff7a1c', emissive: '#ff7a1c', emissiveIntensity: 0.5 }));
  scene.add(arrow);

  /* ---------- The robot ---------- */

  const { robot, body, head, arms, face, wheels } = buildRobot();
  for (const wheel of wheels) {
    // In this world it rolls the way it looks.
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = Math.PI / 2;
  }
  const shade = contactShadow(1.5, 1.3, 0.45);
  scene.add(robot, shade);
  const work = giveChores({ body, head, arms }, 0.4);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set<string>();
  const view = new Vector3();
  /** The place on the ground that the camera looks at, and its distance. Both glide to where they should be. */
  const focus = new Vector3();
  let reach = 1;
  let gliding = false;
  /** What the reader chose: how far from the robot, and how close. */
  const pan = new Vector2();
  let zoom = 1;
  let path: { x: number; z: number }[] = [];
  let near: Placed | undefined;
  let next: Placed | undefined;
  let speed = 0;
  let last = 0;
  let frame = 0;
  let hop = 0;
  let onScreen = false;
  /** Seconds left of the landing, when the robot falls out of the sky. */
  let landing = calm.matches ? 0 : LANDING;
  let found = 0;
  /** The fingers, or the mouse, on the world. */
  const fingers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  const expression: Face = { ...calmFace };

  const inside = ({ x, z, width, depth }: Land, px: number, pz: number, margin: number, reach = -margin) =>
    Math.abs(px - x) <= width / 2 - margin && Math.abs(pz - z) <= depth / 2 + reach;
  const canStand = (x: number, z: number) => lands.some((land) => inside(land, x, z, 0.5)) || bridges.some((bridge) => inside(bridge, x, z, 0.35, 0.9));

  function landAt(x: number, z: number) {
    let best = 0;
    let distance = Infinity;
    lands.forEach((land, index) => {
      const away = Math.hypot(Math.max(0, Math.abs(x - land.x) - land.width / 2), Math.max(0, Math.abs(z - land.z) - land.depth / 2));
      if (away < distance) [best, distance] = [index, away];
    });
    return best;
  }

  /** Goes over the bridges between two islands. */
  function drive(x: number, z: number) {
    const goal = landAt(x, z);
    const land = lands[goal]!;
    const target = {
      x: MathUtils.clamp(x, land.x - land.width / 2 + 0.6, land.x + land.width / 2 - 0.6),
      z: MathUtils.clamp(z, land.z - land.depth / 2 + 0.6, land.z + land.depth / 2 - 0.6),
    };
    path = [];
    let here = landAt(robot.position.x, robot.position.z);
    while (here !== goal) {
      const forward = goal > here;
      const bridge = bridges[forward ? here : here - 1]!;
      const near = { x: bridge.x, z: bridge.z + (forward ? 1 : -1) * (bridge.depth / 2 + 0.7) };
      path.push(near, { x: bridge.x, z: bridge.z * 2 - near.z });
      here += forward ? 1 : -1;
    }
    path.push(target);
    recentre();
    if (calm.matches) {
      robot.position.set(target.x, 0, target.z);
      path = [];
    }
    wake();
  }
  /** Beside a robot, or in front of a pad. */
  const parking = ({ stop, x, z }: Placed) => (stop.bot ? { x: x - 1.5, z: z + 0.9 } : { x, z: z + FRONT });
  function visit(placed: Placed) {
    const { x, z } = parking(placed);
    drive(x, z);
  }

  function aim(snap = false) {
    const wide = camera.aspect > 1.3;
    // Starts close to the ground and pulls back while the robot lands.
    const fall = 1 - MathUtils.smootherstep(landing / LANDING, 0, 1) * 0.45;
    view.set(robot.position.x * (wide ? 0.4 : 1), 0, robot.position.z - 1);
    const [baseX, baseZ] = [view.x, view.z];
    view.x = MathUtils.clamp(baseX + pan.x, bounds.left, bounds.right);
    view.z = MathUtils.clamp(baseZ + pan.y, bounds.back, bounds.front);
    if (pan.x || pan.y) pan.set(view.x - baseX, view.z - baseZ);
    const rate = snap || calm.matches ? 1 : pan.x || pan.y || Math.abs(zoom - reach) > 0.01 ? 0.2 : 0.09;
    focus.lerp(view, rate);
    reach += (zoom - reach) * rate;
    gliding = focus.distanceTo(view) > 0.01 || Math.abs(zoom - reach) > 0.002;
    const distance = (wide ? 1 : 1.12) * fall * reach;
    camera.position.set(focus.x, 9.6 * distance, focus.z + 10.5 * distance);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    // The shadows cover what is in view.
    const cover = Math.max(1, reach);
    sun.target.position.copy(focus);
    sun.position.set(focus.x - 6 * cover, 14 * cover, focus.z + 10 * cover);
    if (Math.abs(sun.shadow.camera.right - 13 * cover) > 0.1) {
      Object.assign(sun.shadow.camera, { left: -13 * cover, right: 13 * cover, top: 13 * cover, bottom: -13 * cover });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }

  /* ---------- The view of the reader ---------- */

  const bounds = {
    left: Math.min(...lands.map(({ x, width }) => x - width / 2)),
    right: Math.max(...lands.map(({ x, width }) => x + width / 2)),
    back: edge,
    front: 0,
  };
  function recentre() {
    pan.set(0, 0);
    events.look(false);
  }
  const ray = new Raycaster();
  function point(clientX: number, clientY: number) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera);
  }
  /** The place on the ground below the pointer. */
  function ground(clientX: number, clientY: number) {
    point(clientX, clientY);
    const { origin, direction } = ray.ray;
    return origin.clone().addScaledVector(direction, -origin.y / direction.y);
  }
  /** The ground stays below the finger. */
  function moveView(fromX: number, fromY: number, toX: number, toY: number) {
    const shift = ground(fromX, fromY).sub(ground(toX, toY));
    const [x, z] = [MathUtils.clamp(view.x + shift.x, bounds.left, bounds.right) - view.x, MathUtils.clamp(view.z + shift.z, bounds.back, bounds.front) - view.z];
    pan.x += x;
    pan.y += z;
    focus.x += x;
    focus.z += z;
    aim();
    events.look(true);
    wake();
  }
  /** Goes closer to a place, which stays where it is on the screen. Says whether anything changed. */
  function zoomTo(factor: number, place = focus.clone()) {
    const wanted = MathUtils.clamp(zoom * factor, NEAREST, FURTHEST);
    if (Math.abs(wanted - zoom) < 0.001) return false;
    zoom = wanted;
    const target = place.clone().lerp(focus, zoom / reach);
    // On the robot itself, the view keeps following it.
    if (pan.x || pan.y || target.distanceTo(focus) > 0.01) {
      pan.x += target.x - view.x;
      pan.y += target.z - view.z;
      view.copy(target);
      events.look(true);
    }
    wake();
    return true;
  }
  function zoomBy(way: -1 | 0 | 1) {
    if (way) return void zoomTo(way > 0 ? 0.72 : 1 / 0.72);
    zoom = 1;
    recentre();
    wake();
  }

  function step(delta: number, time: number) {
    let x = Number(keys.has('right')) - Number(keys.has('left'));
    let z = Number(keys.has('down')) - Number(keys.has('up'));
    if (x || z) path = [];
    else if (path.length) {
      x = path[0]!.x - robot.position.x;
      z = path[0]!.z - robot.position.z;
      if (Math.hypot(x, z) < 0.15) {
        path.shift();
        if (!path.length) x = z = 0;
      }
    }
    const length = Math.hypot(x, z);
    const slowing = path.length === 1 ? Math.min(1, length / 1.4 + 0.15) : 1;
    speed = MathUtils.damp(speed, length ? SPEED * slowing : 0, length ? 6 : 14, delta);
    if (length) {
      const move = Math.min(speed * delta, path.length ? length : Infinity);
      const [nextX, nextZ] = [robot.position.x + (x / length) * move, robot.position.z + (z / length) * move];
      if (canStand(nextX, nextZ)) robot.position.set(nextX, 0, nextZ);
      else if (canStand(nextX, robot.position.z)) robot.position.x = nextX;
      else if (canStand(robot.position.x, nextZ)) robot.position.z = nextZ;
      for (const wheel of wheels) wheel.rotation.z -= move / 0.2;
    }
    // Looks where it drives, and at the reader when it stands.
    const heading = length ? Math.atan2(x, z) : 0;
    const turn = Math.atan2(Math.sin(heading - robot.rotation.y), Math.cos(heading - robot.rotation.y));
    robot.rotation.y += turn * Math.min(1, delta * (length ? 11 : 5));

    for (const token of tokens) {
      if (!token.visible || Math.hypot(token.position.x - robot.position.x, token.position.z - robot.position.z) > 0.75) continue;
      token.visible = false;
      events.collect(++found, totalTokens);
    }

    const distance = (placed: Placed) => Math.min(Math.hypot(placed.x - robot.position.x, placed.z - robot.position.z), Math.hypot(parking(placed).x - robot.position.x, parking(placed).z - robot.position.z));
    const closest = stops.reduce((best, placed) => (distance(placed) < distance(best) ? placed : best));
    const reached = distance(closest) < 1.25 ? closest : undefined;
    // Stops that it only passes on the way stay quiet.
    if (reached !== near && (!path.length || !reached)) {
      near = reached;
      if (near) {
        events.arrive(near.stop);
        hop = 0.6;
      } else events.leave();
    }

    hop = calm.matches ? 0 : Math.max(0, hop - delta);
    const live = calm.matches ? 0 : time;
    if (landing > 0) {
      landing = Math.max(0, landing - delta);
      const age = 1 - landing / LANDING;
      // One fall and two bounces.
      robot.position.y = age < 0.5 ? 9 * (1 - (age / 0.5) ** 2) : age < 0.8 ? Math.sin(((age - 0.5) / 0.3) * Math.PI) * 0.9 : Math.sin(((age - 0.8) / 0.2) * Math.PI) * 0.25;
    } else robot.position.y = Math.sin((hop / 0.6) * Math.PI) * 0.35;
    shade.position.set(robot.position.x, 0.03, robot.position.z);
    shade.visible = robot.position.y < 1;
    body.rotation.x = MathUtils.damp(body.rotation.x, length ? 0.12 : 0, 8, delta);
    body.position.y = Math.sin(live * 3.2) * 0.03;
    head.rotation.z = Math.sin(live * 1.6) * 0.06;
    head.rotation.y = length ? 0 : Math.sin(live * 0.8) * 0.35;
    const cheering = hop > 0 || landing > 0;
    arms[0].rotation.z = cheering ? -2.3 : -0.2 - Math.abs(Math.sin(live * 2.4)) * 0.1;
    arms[1].rotation.z = cheering ? 2.3 : 0.2 + Math.abs(Math.sin(live * 2.4)) * 0.1;
    arms[0].rotation.x = Math.sin(live * (length ? 9 : 2.4)) * 0.4;
    arms[1].rotation.x = -arms[0].rotation.x;
    // It looks after the islands, and brings a parcel along when it drives.
    work(cheering ? undefined : length ? 'carry' : takeTurns(['water', 'sweep', 'fix', 'note'], live), live, delta, calm.matches);
    const wanted = faces[hop ? 'happy' : length ? 'eager' : near ? 'happy' : 'curious'];
    for (const key of Object.keys(wanted) as (keyof Face)[]) expression[key] = MathUtils.damp(expression[key], wanted[key], 10, delta);
    face.draw(expression, live && live % 3.4 < 0.13 ? 0.1 : 1);

    for (const { bot, gem, group } of stops) {
      if (bot && Math.abs(group.position.z - focus.z) < 22 * Math.max(1, reach)) {
        bot.move(live);
        // Everyone turns to the visitor.
        group.rotation.y = MathUtils.damp(group.rotation.y, MathUtils.clamp(Math.atan2(robot.position.x - group.position.x, robot.position.z - group.position.z), -0.9, 0.9), 4, delta);
      }
      if (gem?.visible) {
        gem.rotation.y = live * 1.5;
        gem.position.y = 1.1 + Math.sin(live * 2 + group.position.x) * 0.12;
      }
    }
    tokens.forEach((token, index) => {
      token.rotation.y = live * 2.5 + index;
      token.position.y = 0.55 + Math.sin(live * 3 + index) * 0.09;
    });
    for (const item of nature) if (Math.abs(item.group.position.z - focus.z) < 26 * Math.max(1, reach)) item.move(live);
    clouds.forEach((cloud, index) => (cloud.position.y += Math.sin(live * 0.6 + index) * 0.002));
    arrow.visible = !!next && next !== near;
    if (next) {
      arrow.position.set(next.x, 2 + Math.sin(live * 4) * 0.18, next.z);
      arrow.rotation.y = live * 2;
    }
    return length > 0 || hop > 0 || landing > 0 || speed > 0.05;
  }

  function draw(time: number) {
    const busy = path.length > 0 || keys.size > 0 || hop > 0 || landing > 0 || gliding || fingers.size > 0;
    // Idle movement is slow, so half of the frames are enough.
    if (last && !busy && time - last < 28) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    const moving = step(delta, time / 1000);
    aim();
    renderer.render(scene, camera);
    frame = onScreen && (moving || gliding || !calm.matches) ? requestAnimationFrame(draw) : 0;
  }
  function wake() {
    if (frame || !onScreen) return;
    last = 0;
    frame = requestAnimationFrame(draw);
  }

  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    aim(true);
    renderer.render(scene, camera);
    wake();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    onScreen = entry!.isIntersecting;
    wake();
  }).observe(canvas);
  calm.addEventListener('change', wake);

  /** The dark theme is night. */
  function theme() {
    const night = document.documentElement.dataset.theme === 'dark';
    sky.intensity = night ? 0.5 : 1.1;
    sun.intensity = night ? 1.6 : 3.8;
    sun.color.set(night ? '#a9c1ff' : '#fff0d2');
    realistic(renderer, scene, night ? { sky: '#31456e', ground: '#1d2a33', sun: '#a9c1ff', strength: 0.35 } : { sky: '#cfe8fb', ground: '#7c8f5e', sun: '#fff1d6', strength: 0.7 });
    wake();
  }
  new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  theme();

  /* ---------- Controls ---------- */

  // The mouse moves the view, and so does a finger that starts sideways: up and down scrolls the page.
  // Two fingers move and zoom.
  canvas.addEventListener('pointerdown', ({ pointerId, clientX, clientY, button }) => {
    if (button) return;
    if (!fingers.size) dragging = false;
    fingers.set(pointerId, { x: clientX, y: clientY });
  });
  canvas.addEventListener('pointermove', ({ pointerId, pointerType, clientX, clientY }) => {
    const finger = fingers.get(pointerId);
    if (!finger) return;
    const other = [...fingers].find(([id]) => id !== pointerId)?.[1];
    if (!dragging) {
      const [x, y] = [Math.abs(clientX - finger.x), Math.abs(clientY - finger.y)];
      if (!other && (Math.hypot(x, y) < 7 || (pointerType === 'touch' && y > x))) return;
      dragging = true;
      canvas.dataset.dragging = '';
    }
    canvas.setPointerCapture(pointerId);
    if (other) {
      const [x, y] = [(clientX + other.x) / 2, (clientY + other.y) / 2];
      moveView((finger.x + other.x) / 2, (finger.y + other.y) / 2, x, y);
      const [before, after] = [Math.hypot(finger.x - other.x, finger.y - other.y), Math.hypot(clientX - other.x, clientY - other.y)];
      if (before > 10 && after > 10) zoomTo(before / after, ground(x, y));
    } else moveView(finger.x, finger.y, clientX, clientY);
    fingers.set(pointerId, { x: clientX, y: clientY });
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, ({ pointerId }) => {
      fingers.delete(pointerId);
      if (!fingers.size) delete canvas.dataset.dragging;
    });
  }
  canvas.addEventListener('pointerleave', ({ pointerId }) => fingers.delete(pointerId));
  for (const name of ['touchstart', 'touchmove'] as const) {
    canvas.addEventListener(name, (event) => event.touches.length > 1 && event.cancelable && event.preventDefault(), { passive: false });
  }
  // The wheel belongs to the page until the reader has clicked the world, and again at the ends of the zoom.
  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && document.activeElement !== canvas) return;
    const turn = MathUtils.clamp(event.deltaY * (event.deltaMode ? 30 : 1), -240, 240);
    if (zoomTo(Math.exp(turn * (event.ctrlKey ? 0.006 : 0.0016)), ground(event.clientX, event.clientY)) || event.ctrlKey) event.preventDefault();
  }, { passive: false });

  canvas.addEventListener('click', ({ clientX, clientY }) => {
    // The end of a drag is not a tap.
    if (dragging) return void (dragging = false);
    point(clientX, clientY);
    const hit = ray.intersectObjects(stops.map(({ group }) => group))[0];
    if (hit) {
      const placed = stops.find(({ group }) => {
        let item: typeof hit.object | null = hit.object;
        while (item && item !== group) item = item.parent;
        return !!item;
      });
      if (placed) return visit(placed);
    }
    if (ray.intersectObject(robot)[0]) {
      hop = 0.6;
      return wake();
    }
    const { x, z } = ground(clientX, clientY);
    drive(x, z);
  });

  const names: Record<string, string> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const way = ({ '+': 1, '=': 1, '-': -1, '0': 0 } as const)[event.key];
    if (way !== undefined) return zoomBy(way);
    const key = names[event.code];
    if (!key) return;
    if (pan.x || pan.y) recentre();
    // Only while the world has the focus. Elsewhere the arrows scroll the page.
    event.preventDefault();
    keys.add(key);
    wake();
  });
  addEventListener('keyup', (event) => keys.delete(names[event.code] ?? ''));
  canvas.addEventListener('blur', () => keys.clear());

  return {
    canvas,
    zoom: zoomBy,
    update(done, place = false) {
      for (const { stop, gem } of stops) if (gem) gem.visible = done.has(stop.id);
      next = stops.find(({ stop }) => !stop.bot && !done.has(stop.id));
      if (place) {
        const start = next ?? stops[0]!;
        robot.position.set(start.x, 0, start.z + FRONT);
        path = [];
        aim(true);
      }
      wake();
    },
    goTo(id) {
      const placed = stops.find(({ stop }) => stop.id === id);
      if (placed) visit(placed);
    },
  };
}
