/** Turns the real output of an example into a small guessing game. Every wrong option differs from it. */
export interface Guess {
  ask: string;
  options: { text: string; right: boolean; code: boolean }[];
}

const errors = ['TypeError', 'NameError', 'ValueError', 'IndexError', 'KeyError', 'AttributeError', 'ZeroDivisionError'];
/** The result changes from run to run, or depends on what someone types. */
const unpredictable = /\b(random|input|time|datetime|id|uuid|getpid|perf_counter)\b/;

/** The same number for the same text, so an example always offers the same options. */
const hash = (text: string) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

function twist(output: string): string | undefined {
  const lines = output.split('\n');
  const swapBoolean = output.replace(/\b(True|False)\b/, (word) => (word === 'True' ? 'False' : 'True'));
  if (swapBoolean !== output) return swapBoolean;
  // Change the last whole number, but not a digit inside a word, a date or a decimal.
  const numbers = [...output.matchAll(/(?<![\w.\-:/])\d{1,6}(?![\w\-:/]|\.\d)/g)];
  const last = numbers.at(-1);
  if (last) {
    const value = Number(last[0]);
    const other = value === 0 ? 1 : hash(output) % 2 ? value + 1 : value - 1;
    return output.slice(0, last.index) + other + output.slice(last.index + last[0].length);
  }
  const different = lines.findIndex((line, index) => index > 0 && line !== lines[index - 1]);
  if (different > 0) {
    [lines[different - 1], lines[different]] = [lines[different]!, lines[different - 1]!];
    return lines.join('\n');
  }
}

/** Undefined when the example is too long or too uncertain to guess. */
export function makeGuess(code: string, output: string, failed: boolean): Guess | undefined {
  const text = output.trimEnd();
  const seed = hash(code + text);
  const option = (value: string, right = false, isCode = true) => ({ text: value, right, code: isCode });
  let options: Guess['options'];
  let ask: string;

  if (failed) {
    const name = text.split('\n').at(-1)!.match(/^(\w*Error)\b/)?.[1];
    if (!name) return;
    const others = errors.filter((error) => error !== name);
    ask = 'This one breaks. Which error stops it?';
    options = [option(name, true), option(others[seed % others.length]!), option(others[(seed + 3) % others.length]!)];
  } else {
    const lines = text.split('\n');
    if (!text || unpredictable.test(code) || lines.length > 6 || lines.some((line) => line.length > 44)) return;
    const wrong = twist(text);
    ask = 'What will it print?';
    options = [option(text, true), ...(wrong && wrong !== text ? [option(wrong)] : []), option('It stops with an error', false, false)];
    if (options.length < 3) options.push(option('Nothing at all', false, false));
  }
  const turn = seed % options.length;
  return { ask, options: [...options.slice(turn), ...options.slice(0, turn)] };
}
