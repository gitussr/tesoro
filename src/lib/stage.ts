/** Wakes the SORO of a `SoroStage`: the 3D model, his scene and his sound button. */
import { playFinale, type Finale } from './finale';
import { isSoundOn, setSound, unlock, unlockEarly } from './robot-sound';
import { say } from './soro-voice';

export interface Stage {
  /** Both return false when there is no moving SORO, so that the page can answer in another way. */
  celebrate(): boolean;
  /** Plays the whole scene again, from the moment he rolls in. */
  restart(): boolean;
}

export function startScene(box: HTMLElement, praise?: () => string): Stage {
  let finale: Finale | undefined;

  // The 3D SORO is fetched while the reader is still some way above the box. Without WebGL, or when the
  // reader saves data, the drawn SORO plays the same scene.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    box.dataset.away = '';
    new IntersectionObserver(async ([entry], observer) => {
      if (!entry!.isIntersecting) return;
      observer.disconnect();
      const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
      if (!connection?.saveData) {
        await import('./soro3d')
          .then(({ bringToLife }) => bringToLife(box.querySelector<SVGElement>('[data-buddy]')!))
          .catch(() => {});
      }
      await unlockEarly();
      finale = playFinale(box, praise);
    }, { rootMargin: '1500px' }).observe(box);
  }

  // Browsers keep the page silent until the first click or key.
  for (const type of ['click', 'keydown']) document.addEventListener(type, () => isSoundOn() && unlock(), { capture: true, once: true });
  const sound = box.querySelector<HTMLButtonElement>('[data-sound]')!;
  const paint = () => sound.setAttribute('aria-pressed', String(isSoundOn()));
  paint();
  sound.hidden = false;
  sound.addEventListener('click', () => {
    setSound(!isSoundOn());
    paint();
    if (isSoundOn()) say('Hello!', 'happy');
  });

  return {
    celebrate() {
      finale?.celebrate();
      return !!finale;
    },
    restart() {
      paint();
      finale?.restart();
      return !!finale;
    },
  };
}
