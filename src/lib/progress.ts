/**
 * Reading progress, kept in this browser only. Runs on the client.
 *
 * Markup contract:
 * - [data-chapter-id] containing [data-done-mark]: the mark shows when that chapter is complete.
 * - [data-progress-for="id id"]: its text becomes "n of m chapters complete" once n > 0.
 * - An optional [data-progress-fill] under the same parent gets the completed percentage as its width.
 */
const KEY = 'tesoro-progress';

export function getCompleted(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Returns false when the browser refuses to store the change. */
export function setCompleted(id: string, done: boolean): boolean {
  const completed = getCompleted();
  if (done) completed.add(id);
  else completed.delete(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...completed]));
  } catch {
    return false;
  }
  paintProgress();
  document.dispatchEvent(new Event('tesoro:progress'));
  return true;
}

export function paintProgress(): void {
  const completed = getCompleted();

  document.querySelectorAll<HTMLElement>('[data-chapter-id]').forEach((element) => {
    const mark = element.querySelector<HTMLElement>('[data-done-mark]');
    if (mark) mark.hidden = !completed.has(element.dataset.chapterId!);
  });

  document.querySelectorAll<HTMLElement>('[data-progress-for]').forEach((element) => {
    const ids = element.dataset.progressFor!.split(' ');
    const done = ids.filter((id) => completed.has(id)).length;
    const fill = element.parentElement?.querySelector<HTMLElement>('[data-progress-fill]');
    if (fill) fill.style.width = `${(done / ids.length) * 100}%`;
    element.dataset.initial ??= element.textContent!.trim();
    element.textContent =
      done > 0
        ? `${done} of ${ids.length} available ${ids.length === 1 ? 'chapter' : 'chapters'} complete`
        : element.dataset.initial;
  });
}
