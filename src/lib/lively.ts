/**
 * Keeps every flat robot playful: its eyes follow the pointer, and it jumps and speaks when it is
 * pointed at or tapped. Each phase robot has its own voice.
 * The idle movement itself is CSS, in Buddy.astro and PhaseBot.astro.
 */
import { isSoundOn, speak, unlock, voice } from './robot-sound';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const selector = '[data-lively]';
let started = false;

function look({ clientX, clientY }: PointerEvent) {
  if (calm.matches) return;
  for (const robot of document.querySelectorAll<HTMLElement | SVGElement>(selector)) {
    const { left, top, width, height } = robot.getBoundingClientRect();
    if (!width || top > innerHeight || top + height < 0) continue;
    const x = clientX - left - width / 2;
    const y = clientY - top - height / 3;
    const reach = Math.max(120, Math.hypot(x, y));
    robot.style.setProperty('--look-x', `${((x / reach) * 4).toFixed(1)}px`);
    robot.style.setProperty('--look-y', `${((y / reach) * 3).toFixed(1)}px`);
  }
}

const tricks: Keyframe[][] = [
  [{ transform: 'none' }, { transform: 'translateY(-16px) scale(0.96, 1.06)' }, { transform: 'translateY(0) scale(1.08, 0.9)' }, { transform: 'translateY(-7px)' }, { transform: 'none' }],
  [{ transform: 'none' }, { transform: 'translateY(-12px) rotate(180deg)' }, { transform: 'rotate(360deg)' }],
  [{ transform: 'none' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(-9deg)' }, { transform: 'none' }],
];

function play(robot: Element) {
  if (calm.matches || robot.getAnimations().some(({ id }) => id === 'trick')) return;
  const trick = tricks[Math.floor(Math.random() * tricks.length)]!;
  robot.animate(trick, { id: 'trick', duration: 650, easing: 'ease-in-out' });
}

function talk(robot: SVGElement) {
  if (!isSoundOn()) return;
  if (robot.dataset.voice) voice(Number(robot.dataset.voice));
  else speak('happy');
}

/** The robot itself, or the link or panel that holds one. */
function robotAt(target: EventTarget | null) {
  const area = (target as Element).closest<Element>(`${selector}, a, summary`);
  return { area, robot: area?.matches(selector) ? (area as SVGElement) : area?.querySelector<SVGElement>(selector) };
}

/** Safe to call from every robot on the page. */
export function enliven(): void {
  if (started) return;
  started = true;
  // SORO always has something to do, and never the same thing for long.
  let turn = 0;
  setInterval(() => {
    if (document.hidden || calm.matches) return;
    turn++;
    for (const robot of document.querySelectorAll<SVGElement>('[data-tasks]')) {
      const tasks = robot.dataset.tasks!.split(' ');
      robot.dataset.task = tasks[turn % tasks.length];
    }
  }, 6000);
  let queued = false;
  addEventListener('pointermove', (event) => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      look(event);
    });
  }, { passive: true });
  document.addEventListener('pointerover', (event) => {
    const { area, robot } = robotAt(event.target);
    if (event.pointerType !== 'mouse' || !robot || area!.contains(event.relatedTarget as Node | null)) return;
    play(robot);
    // Browsers keep this silent until the first click on the page.
    talk(robot);
  });
  document.addEventListener('click', (event) => {
    const { robot } = robotAt(event.target);
    if (!robot) return;
    if (isSoundOn()) unlock();
    play(robot);
    talk(robot);

    // Leaving the page at once would cut the robot off, so let it say hello first.
    const link = robot.closest('a');
    const plain = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
    if (link && plain && !event.defaultPrevented && !calm.matches && link.pathname !== location.pathname) {
      event.preventDefault();
      setTimeout(() => location.assign(link.href), 550);
    }
  });
}
