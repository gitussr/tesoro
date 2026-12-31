/** Shows how many gems the reader has. A new one drops in, turns, and the number goes up. */
import type { Gem } from './gem3d';
import { sfx } from './soro-voice';

let gem: Gem | undefined;
let asked = false;

/** Fetches the 3D gem before it is needed. Until then, or without WebGL, the drawn one plays the same part. */
export function prepare(prize: HTMLElement): void {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (asked || connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  asked = true;
  import('./gem3d').then(({ showGem }) => (gem = showGem(prize.querySelector<HTMLElement>('[data-gem]')!))).catch(() => {});
}

export async function collect(prize: HTMLElement, total: number, fresh: boolean): Promise<void> {
  const find = (name: string) => prize.querySelector<HTMLElement>(`[data-${name}]`)!;
  const stone = find('gem');
  const counter = find('gem-count');
  const moving = [stone, counter, find('plus'), find('stars')];
  for (const part of moving) for (const animation of part.getAnimations()) animation.cancel();

  prepare(prize);
  counter.textContent = String(total);
  if (!fresh || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  counter.textContent = String(total - 1);
  gem?.whirl();
  sfx('pop', 0.1);
  find('stars').animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], { duration: 700 });
  try {
    await stone.animate([
      { transform: 'translateY(-130px) scale(0.4)', opacity: 0, easing: 'cubic-bezier(.4, 0, 1, .7)' },
      { transform: 'none', opacity: 1, offset: 0.36, easing: 'ease-out' },
      { transform: 'translateY(7px) scale(1.2, 0.78)', offset: 0.45, easing: 'ease-out' },
      { transform: 'translateY(-20px) scale(1.12, 1.2)', offset: 0.66, easing: 'ease-in' },
      { transform: 'scale(1.06, 0.92)', offset: 0.84 },
      { transform: 'none' },
    ], { duration: 950 }).finished;
  } catch {
    // The reader moved on. The next call has already set everything.
    return;
  }

  counter.textContent = String(total);
  sfx('gem');
  counter.parentElement!.animate([{ transform: 'none' }, { transform: 'scale(1.5) rotate(-6deg)', offset: 0.3 }, { transform: 'scale(0.92)', offset: 0.65 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
  find('plus').animate([
    { transform: 'translateY(26px) scale(0.3)', opacity: 0 },
    { transform: 'scale(1.15) rotate(-6deg)', opacity: 1, offset: 0.2 },
    { transform: 'rotate(-4deg)', opacity: 1, offset: 0.75 },
    { transform: 'translateY(-22px) rotate(-4deg)', opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' });
}
