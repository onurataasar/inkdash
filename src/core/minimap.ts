import { wordSpans, type BookContent } from './model';

/** Letters on a line of the map. */
export const COLS = 84;
const PICTURE = 14;
export type LineKind = 'text' | 'head' | 'gap' | 'picture';

/** The book laid out as a narrow column of tiny lines. */
export interface BookMap {
  /** First word on or after each line. */
  word: Uint32Array;
  kind: LineKind[];
  /** Where the words of each line start in `runs`, with one more at the end. */
  from: Uint32Array;
  /** Pairs of column and length. */
  runs: Uint8Array;
}

export function mapBook(content: BookContent): BookMap {
  const word: number[] = [], kind: LineKind[] = [], from: number[] = [], runs: number[] = [];
  const line = (w: number, k: LineKind) => { word.push(w); kind.push(k); from.push(runs.length); };
  for (const s of content.sections) {
    let at = s.start;
    for (const b of s.blocks) {
      if (b.k === 'img') { for (let i = 0; i < PICTURE; i++) line(at, 'picture'); line(at, 'gap'); continue; }
      const spans = wordSpans(b.t);
      if (!spans.length) { line(at, 'gap'); continue; }
      const head = b.k === 'h1' || b.k === 'h2' || b.k === 'h3';
      if (head && word.length) { line(at, 'gap'); line(at, 'gap'); }
      let col = COLS;
      spans.forEach((w, i) => {
        // Headings are drawn larger, so fewer letters fit.
        const len = Math.min(COLS, (w.end - w.start) * (head ? 2 : 1));
        if (col + len > COLS) { line(at + i, head ? 'head' : 'text'); col = i || head ? 0 : 3; }
        runs.push(Math.min(col, COLS - 1), Math.min(len, COLS - col));
        col += len + (head ? 2 : 1);
      });
      at += spans.length;
      if (head || b.k === 'quote' || b.k === 'pre') line(at, 'gap');
    }
  }
  from.push(runs.length);
  return { word: Uint32Array.from(word), kind, from: Uint32Array.from(from), runs: Uint8Array.from(runs) };
}

/** The last line that starts at or before a word, and has words on it if any does. */
export function lineOf(map: BookMap, word: number): number {
  let lo = 0, hi = map.word.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (map.word[mid] <= word) lo = mid; else hi = mid - 1; }
  while (lo > 0 && map.from[lo] === map.from[lo + 1] && map.word[lo - 1] === map.word[lo]) lo--;
  return lo;
}
/** The word at a line and column. */
export function wordAt(map: BookMap, line: number, col: number): number {
  const l = Math.max(0, Math.min(map.word.length - 1, line)), a = map.from[l], n = (map.from[l + 1] - a) / 2;
  let i = 0;
  while (i < n - 1 && map.runs[a + 2 * (i + 1)] <= col) i++;
  return map.word[l] + i;
}
