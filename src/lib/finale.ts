/**
 * SORO congratulates the reader, offers the gem once, then guides
 * them to the next chapter.
 */
import { say, sfx, type Sound } from './soro-voice';

export interface Finale {
  celebrate(): void;
  /** Plays the scene again, from the moment he rolls in. */
  restart(): void;
}

interface Spot {
  x: number;
  y: number;
}

interface Pose {
  x?: number;
  y?: number;
  turn?: number;
  size?: [number, number];
  offset?: number;
  easing?: string;
}

export function playFinale(box: HTMLElement, praise = () => 'Well done!'): Finale {
  const find = (name: string) =>
    box.querySelector<HTMLElement>(`[data-${name}]`)!;

  // The actor moves over the page. The bend inside it leans and squashes, which the 3D SORO does with his body only.
  const actor = find('actor');
  const bend = find('bend');
  const soro = find('buddy');
  const speech = find('speech');
  const line = find('line');
  const beam = find('beam');
  const go = find('go');
  /** Only the end of a chapter has this one. */
  const complete = box.querySelector<HTMLElement>('[data-complete]');
  const hit = find('hit');
  const dust = find('dust');
  const home = actor.parentElement!;
  /** On a low stage the words are beside him, not above him. */
  const low = 'low' in box.dataset;
  const words = box.querySelector<HTMLElement>('.words')!;
  const buttons = complete ? [go, complete] : [go];
  const phone = matchMedia('(max-width: 639px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let at: Spot = { x: 0, y: 0 };
  let visible = false;
  let entered = false;
  let offered = false;
  let party = false;
  let travel = true;
  let beat = 0;
  let running = false;
  // The scene repeats, but its sounds do not: after one round he works in silence, until the reader does something.
  let hushed = false;
  const play = (name: Sound, delay = 0) => void (hushed || sfx(name, delay));
  let hovered: HTMLElement | null = null;
  let focused: HTMLElement | null = null;

  const done = () => !complete || complete.getAttribute('aria-pressed') === 'true';
  /** The button that the reader aims at. A chapter that is complete needs no more help there. */
  const held = () => [focused, hovered].find((button) => button && !(button === complete && done()));
  const awake = () => visible && !document.hidden && box.isConnected;

  actor.style.pointerEvents = 'none';
  beam.style.pointerEvents = 'none';
  hit.style.pointerEvents = 'none';
  dust.style.pointerEvents = 'none';

  // Cancelling a scene also cancels its unfinished movements and waits.
  const interrupted = Symbol('interrupted');
  const animations = new Set<Animation>();
  let cancelWait: (() => void) | undefined;

  function animate(el: Element, frames: Keyframe[], duration: number) {
    const animation = el.animate(frames, {
      duration: reduced.matches ? 1 : duration,
      fill: 'none',
    });
    animations.add(animation);
    const forget = () => animations.delete(animation);
    animation.finished.then(forget, forget);
    return animation;
  }

  function pause(ms: number) {
    return new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        cancelWait = undefined;
        resolve();
      }, ms);
      cancelWait = () => {
        clearTimeout(timer);
        cancelWait = undefined;
        reject(interrupted);
      };
    });
  }

  /** Hangs the bubble over his head at a place, and keeps it inside the box. The tail stays on his head. */
  function hang(spot: Spot) {
    const middle = home.offsetWidth / 2;
    const x = home.offsetLeft + spot.x;
    const edge = low ? words.offsetLeft - 4 : box.clientWidth - 16;
    const room = edge - speech.offsetWidth - x;
    const left = Math.max((low ? 8 : 16) - x, Math.min(middle - speech.offsetWidth * 0.4, room));
    speech.style.setProperty('--left', `${left}px`);
    speech.style.setProperty('--tail', `${middle - left}px`);
  }

  function act(mood: string, task: string, words?: string, look = 0) {
    soro.dataset.mood = mood;
    soro.dataset.task = task;
    soro.style.setProperty('--look-x', `${look}px`);
    soro.style.setProperty('--look-y', task === 'down' ? '5px' : look ? '2px' : '0px');

    if (words === undefined) return;
    if (line.textContent === words) return;

    line.textContent = words;
    hang(at);
    if (!hushed) say(words, mood);
    animate(speech, [
      { transform: 'scale(.95)' },
      { transform: 'scale(1.025)', offset: .65 },
      { transform: 'none' },
    ], 240);
  }

  /** One full turn on the spot, which the 3D SORO makes while he is in the air. */
  function spin() {
    play('spin', 0.15);
    soro.dataset.spins = String(Number(soro.dataset.spins ?? 0) + 1);
  }

  function light(target: Element) {
    const area = box.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2 - area.left - beam.offsetWidth / 2;
    beam.style.transform = `translateX(${x}px)`;
  }

  const place = ({ x = 0, y = 0 }: Pose) => `translate(${at.x + x}px, ${at.y + y}px)`;
  const shape = ({ turn = 0, size = [1, 1] }: Pose) => `rotate(${turn}deg) scale(${size[0]}, ${size[1]})`;

  function stand(spot: Spot) {
    at = { ...spot };
    actor.style.transform = place({});
  }

  async function move(duration: number, ...poses: Pose[]) {
    const frames = (draw: (pose: Pose) => string) => poses.map(({ offset, easing = 'ease-in-out', ...pose }) => ({
      transform: draw(pose),
      easing,
      ...(offset === undefined ? {} : { offset }),
    }));

    try {
      animate(bend, frames(shape), duration);
      await animate(actor, frames(place), duration).finished;
    } catch {
      throw interrupted;
    }
  }

  // Measure from the stationary layout slot, never the moving actor.
  function beside(gap = 0): Spot {
    const h = home.getBoundingClientRect();
    const b = go.getBoundingClientRect();
    return {
      x: b.left - h.right - gap,
      y: b.bottom - h.bottom + h.height * .05,
    };
  }

  function above(button: HTMLElement): Spot {
    const h = home.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    return {
      x: b.left + b.width / 2 - h.left - h.width / 2,
      y: b.top - h.bottom + h.height * .05,
    };
  }

  function puff() {
    if (reduced.matches) return;
    dust.style.transform = `translate(${at.x}px, ${at.y}px)`;
    dust.classList.remove('puff');
    void dust.offsetWidth;
    dust.classList.add('puff');
  }

  function press(button: HTMLElement, depth: number, duration: number) {
    if (held() || reduced.matches) return;
    animate(button, [
      { transform: 'none' },
      { transform: `translateY(${depth}px)`, offset: .2, easing: 'ease-out' },
      { transform: 'translateY(-1px)', offset: .7 },
      { transform: 'none' },
    ], duration);
  }

  async function land(button?: HTMLElement) {
    play(button ? 'boing' : 'land');
    const depth = button ? 5 : 0;
    if (button) press(button, depth, 280);
    else puff();

    await move(280,
      {},
      { y: depth, size: [1.15, .79], offset: .2 },
      { y: -4, size: [.96, 1.05], offset: .7 },
      {},
    );
  }

  async function jump(to: Spot, button?: HTMLElement) {
    const x = to.x - at.x;
    const y = to.y - at.y;
    const lift = phone.matches ? 24 : 32;
    hang(to);
    play('crouch');
    play('jump', 0.19);

    await move(190,
      {},
      { turn: x < 0 ? 5 : -5, size: [1.14, .76] },
    );

    await move(430,
      { turn: x < 0 ? 5 : -5, size: [1.14, .76], easing: 'ease-out' },
      { x: x * .45, y: Math.min(0, y) - lift, turn: x < 0 ? -8 : 8,
        size: [.93, 1.1], offset: .45, easing: 'ease-in' },
      { x, y },
    );

    stand(to);
    await land(button);
  }

  async function enter() {
    entered = true;
    delete box.dataset.away;
    stand({ x: 0, y: 0 });
    light(home);
    play('roll');
    play('brake', 0.52);
    act('happy', 'rest', box.dataset.cheer || 'You did it!');

    await move(900,
      { x: -Math.max(240, home.offsetLeft + home.offsetWidth * 1.5), turn: -10, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { x: 13, turn: 12, offset: .62 },
      { x: -5, turn: -5, offset: .82 },
      {},
    );

    act('proud', 'cheer');
    play('pop');
    play('gem', 0.1);
    await pause(1600);
  }

  async function offerGem(button: HTMLElement) {
    offered = true;
    light(button);
    act('ready', 'rest', 'Grab your gem!', 4);

    if (phone.matches) {
      await jump(beside(6));
    } else {
      await jump(above(button), button);
    }

    act('happy', 'down', undefined, 3);
    await move(500, {}, { turn: 5, size: [1.03, .96] }, {});
    await pause(430);
    act('happy', 'down', 'Click here!', 2);
    await move(400, {}, { turn: 4 }, {});
    await pause(270);
  }

  async function celebrate() {
    hushed = false;
    play('fanfare');
    play('pop', 0.3);
    play('gem', 0.75);
    spin();
    offered = true;
    travel = true;
    beat = 0;

    // Celebrate away from the label, even after a mid-air interruption.
    stand(beside(8));
    light(actor);
    act('happy', 'cheer', praise());

    await move(540,
      {},
      { size: [1.12, .8], offset: .2, easing: 'ease-out' },
      { y: -29, turn: -7, size: [.94, 1.09], offset: .55, easing: 'ease-in' },
      { size: [1.12, .83], offset: .82 },
      {},
    );

    act('proud', 'cheer');
    await pause(1660);
    party = false;
  }

  async function approach() {
    light(go);
    act('ready', 'rest', box.dataset.nudge || 'Follow me!', 4);
    await jump(beside(3));
    travel = false;
  }

  async function point() {
    act('ready', 'rest', 'This way!', 5);
    await pause(250);
    act('happy', 'point', undefined, 4);
    play('ding', 0.25);

    await move(500, {}, { x: 5, turn: 5 }, {});
    await pause(350);
    await move(360, {}, { x: 3, turn: 3 }, {});
    await pause(640);
  }

  async function shove(run: number, duration: number) {
    const back = { x: -run, turn: -10, size: [.96, 1.04] as [number, number] };
    const contact = { x: 4, turn: 8, size: [1.06, .94] as [number, number] };

    play('strain');
    await move(duration, {}, back);
    await move(120, { ...back, easing: 'ease-in' }, contact);

    if (held()) throw interrupted;

    play('push');
    animate(go, [
      { transform: 'none' },
      { transform: 'translate(6px, 4px) scale(.98, .96)', offset: .2 },
      { transform: 'translate(-2px, 0)', offset: .7 },
      { transform: 'none' },
    ], 360);

    animate(hit, [
      { opacity: 0, transform: 'scale(.5)' },
      { opacity: 1, transform: 'scale(1.1)', offset: .3 },
      { opacity: 0, transform: 'scale(1.35)' },
    ], 260);

    await move(360,
      contact,
      { x: 7, turn: 6, offset: .2 },
      { x: -7, turn: -5, offset: .7 },
      {},
    );
  }

  async function push() {
    act('effort', 'push', 'Heave! Ho!', 3);
    await shove(phone.matches ? 12 : 23, 390);
    await pause(260);
    await shove(phone.matches ? 15 : 28, 250);
    await pause(80);
  }

  async function bounce(height: number) {
    play('jump');
    await move(370,
      { size: [1.08, .88], easing: 'ease-out' },
      { y: -height, size: [.94, 1.08], offset: .46, easing: 'ease-in' },
      {},
    );
    await land(go);
  }

  async function jumpOnTop() {
    act('thinking', 'rest', 'New idea!', 3);
    await pause(220);
    act('ready', 'rest');
    spin();
    await jump(above(go), go);

    act('happy', 'rest', 'Boing! Boing!');
    await bounce(phone.matches ? 12 : 14);
    act('effort', 'rest');
    await bounce(phone.matches ? 16 : 20);

    act('oops', 'rest', 'Phew!');
    await jump(beside(3));
  }

  async function rest() {
    play('sigh');
    act('oops', 'rest', 'Click, please!');
    await move(700, {}, { size: [1.05, .93], turn: -3 }, {});
    await pause(900);
    act('happy', 'rest', undefined, 3);
    await pause(1600);
  }

  // A low stage has words right above the button, so he stays beside it.
  const acts = low ? [point, push, rest] : [point, push, jumpOnTop, rest];

  async function encourage(target: HTMLElement) {
    const safe = beside(10);
    light(target);
    hushed = false;
    play('yes');
    act('proud', 'cheer', 'Yes! That one!');

    const a = actor.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const overlaps = a.right > b.left && a.left < b.right;

    // Lift clear first. The reader's target stays uncovered throughout.
    if (overlaps) {
      const y = Math.min(at.y, above(target).y - 8);
      stand({ x: at.x, y });
      const x = safe.x - at.x;
      await move(220,
        { easing: 'ease-out' },
        { x, y: -12, turn: -5 },
      );
      stand({ x: safe.x, y: y - 12 });
    }

    const x = safe.x - at.x;
    const y = safe.y - at.y;
    await move(230,
      {},
      { x: x * .5, y: Math.min(0, y) - 8, offset: .35 },
      { x, y },
    );
    stand(safe);

    // No repeated cheering animation while the reader is aiming.
    while (held() && awake() && !party) await pause(1000);
  }

  async function show() {
    if (running) return;
    running = true;

    try {
      while (awake()) {
        try {
          delete box.dataset.away;

          if (party) {
            entered = true;
            await celebrate();
          } else if (held()) {
            entered = true;
            await encourage(held()!);
          } else if (!entered) {
            await enter();
          } else if (complete && !offered && !done()) {
            await offerGem(complete);
          } else if (travel) {
            await approach();
          } else {
            stand(beside(3));
            light(go);

            if (reduced.matches) {
              act('happy', 'point', 'This way!', 4);
              await pause(1000);
              continue;
            }

            const next = acts[beat]!;
            beat = (beat + 1) % acts.length;
            await next();
            if (beat === 0) hushed = true;
          }
        } catch (error) {
          if (error !== interrupted) throw error;
        }
      }
    } finally {
      running = false;
    }
  }

  function interrupt() {
    // Preserve the current translation when a jump is interrupted.
    const transform = getComputedStyle(actor).transform;
    if (transform !== 'none') {
      const matrix = new DOMMatrixReadOnly(transform);
      at = { x: matrix.m41, y: matrix.m42 };
    }

    for (const animation of animations) animation.cancel();
    animations.clear();
    cancelWait?.();
    dust.classList.remove('puff');
    stand(at);

    if (!awake()) {
      stand(beside(8));
      travel = true;
      return;
    }

    void show();
  }

  function aimChanged() {
    if (held() === go) offered = true;
    travel = true;
    interrupt();
  }

  for (const button of buttons) {
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      hovered = button;
      aimChanged();
    });

    button.addEventListener('pointerleave', () => {
      if (hovered !== button) return;
      hovered = null;
      aimChanged();
    });

    button.addEventListener('focus', () => {
      // A click focuses the button too, but only the keyboard aims with it.
      if (!button.matches(':focus-visible')) return;
      focused = button;
      aimChanged();
    });

    button.addEventListener('blur', () => {
      if (focused !== button) return;
      focused = null;
      aimChanged();
    });

    if (button.matches(':focus-visible')) focused = button;
    if (button.matches(':hover')) hovered = button;
  }

  box.dataset.away = '';

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry) return;
    const next = entry.isIntersecting && entry.intersectionRatio >= .4;
    if (next === visible) return;
    visible = next;
    interrupt();
  }, { threshold: [0, .4] });

  observer.observe(box);

  function refresh() {
    if (!box.isConnected) {
      observer.disconnect();
      document.removeEventListener('visibilitychange', refresh);
      phone.removeEventListener('change', refresh);
      reduced.removeEventListener('change', refresh);
      resize.disconnect();
    }
    travel = true;
    interrupt();
  }

  // Only a new layout matters, not the first report or a longer label.
  let width = box.offsetWidth;
  const resize = new ResizeObserver(() => {
    if (box.offsetWidth === width) return;
    width = box.offsetWidth;
    if (entered) refresh();
  });

  resize.observe(box);
  document.addEventListener('visibilitychange', refresh);
  phone.addEventListener('change', refresh);
  reduced.addEventListener('change', refresh);

  return {
    restart() {
      entered = offered = party = hushed = false;
      travel = true;
      beat = 0;
      box.dataset.away = '';
      interrupt();
    },
    celebrate() {
      party = true;
      offered = true;
      interrupt();
    },
  };
}
