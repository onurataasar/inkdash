import type { FlatWords } from './model';

export const MIN_WPM = 100;
export const MAX_WPM = 1000;
export const WPM_STEP = 25;

const SENTENCE_END = /[.!?…]["'”’»)\]]*$/;
/** A short pause: a comma and the like, or a question or cry in the middle of a sentence. */
const CLAUSE_END = /[,;:–—!?…]["'”’»)\]]*$/;
const TITLE = /^(?:mr|mrs|ms|dr|prof|st|vs|sr|jr|messrs|mme|mlle|capt|col|lt|gen|rev|hon|sn|av|bkz|örn|doç|yrd|alb)$/i;

/** Whether a sentence ends at this word. The words around it tell "3. yüzyıl", "M.Ö." and "J. Smith" apart from a real end. */
export function endsSentence(word: string, next = '', previous = ''): boolean {
  if (!SENTENCE_END.test(word)) return false;
  const after = next.replace(/^[^\p{L}\p{N}]+/u, '');
  if (/^\p{Ll}/u.test(after)) return false;
  if (!/[^.]\.["'”’»)\]]*$/.test(word)) return true;
  const bare = word.replace(/^[^\p{L}\p{N}]+|\.["'”’»)\]]*$/gu, '');
  if (TITLE.test(bare) || /^\p{L}(?:\.\p{L})+$/u.test(bare)) return false;
  if (/^\d/.test(after) && /^(?:\p{L}|no|nr|pp|vol|ch|fig)$/iu.test(bare)) return false; // "s. 12", "No. 5"
  if (after && /^\d{1,2}$/.test(bare)) return false; // "4. Bölüm"
  // A capital letter is an initial, but "So do I." is not.
  if (/^\p{Lu}$/u.test(bare)) return bare === 'I' && /^\p{Ll}/u.test(previous);
  return true;
}
const known = new WeakMap<FlatWords, Uint8Array>();
/** For each word of a book, whether a sentence ends there. */
export function sentenceEnds(words: FlatWords): Uint8Array {
  let ends = known.get(words);
  if (!ends) {
    const t = words.text;
    ends = Uint8Array.from(t, (w, i) => (words.blockEnd[i] || endsSentence(w, t[i + 1], t[i - 1]) ? 1 : 0));
    known.set(words, ends);
  }
  return ends;
}

const letters = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').length;

/** Relative time a word needs: long words and punctuation get longer. */
export function wordWeight(word: string, blockEnd: boolean, ends = endsSentence(word)): number {
  const n = letters(word);
  if (n === 0 && !blockEnd) return word ? 0.5 : 0;
  let w = 1;
  if (n > 7) w += Math.min(0.1 * (n - 7), 0.9);
  if (ends && SENTENCE_END.test(word)) w += 1.1;
  else if (CLAUSE_END.test(word)) w += 0.5;
  if (blockEnd) w += 0.9;
  return w;
}

/** Index of the letter the eye should rest on, slightly left of the middle. */
export function focusIndex(word: string): number {
  const first = word.search(/[\p{L}\p{N}]/u);
  if (first < 0) return 0;
  const n = letters(word);
  const offset = n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4;
  // Count letters only, so an apostrophe or hyphen is never the focus.
  let seen = -1;
  for (let i = first; i < word.length; i++) {
    if (/[\p{L}\p{N}]/u.test(word[i]) && ++seen === offset) return i;
  }
  return first;
}

/** Index one past the last word of the group that starts at `i`. */
export function chunkEnd(words: FlatWords, i: number, size: number): number {
  const MAX_CHARS = 22, ends = sentenceEnds(words);
  let end = i + 1;
  let chars = words.text[i]?.length ?? 0;
  while (end < words.text.length && end - i < size) {
    const prev = words.text[end - 1];
    if (ends[end - 1] || CLAUSE_END.test(prev)) break;
    chars += 1 + words.text[end].length;
    if (chars > MAX_CHARS) break;
    end++;
  }
  return end;
}

/** Start of the group that ends where `i` starts. */
export function chunkBefore(words: FlatWords, i: number, size: number): number {
  for (let s = Math.max(0, i - size); s < i; s++) if (chunkEnd(words, s, size) >= i) return s;
  return Math.max(0, i - 1);
}

/** Splits a group into the part before the focus letter, the letter, the rest. */
export function splitAtFocus(group: string[]): [string, string, string] {
  const text = group.join(' ');
  let at = group.length === 1 ? focusIndex(text) : Math.floor(text.length * 0.45);
  // In a group that point can be a space or a comma: take the nearest letter.
  for (let d = 0; group.length > 1 && d < text.length; d++) {
    const hit = [at + d, at - d].find((i) => /[\p{L}\p{N}]/u.test(text[i] ?? ''));
    if (hit !== undefined) { at = hit; break; }
  }
  // Keep a surrogate pair or combining accent together with its letter.
  let end = at + 1;
  while (end < text.length && /[\p{M}\uDC00-\uDFFF]/u.test(text[end])) end++;
  return [text.slice(0, at), text.slice(at, end), text.slice(end)];
}

/**
 * Timing for a book. Weights are divided by the book's average, so pausing at
 * punctuation does not make the real speed lower than the chosen one.
 */
export class Pace {
  private average: number;
  private ends: Uint8Array;
  private weight = (i: number) => (this.pauses ? wordWeight(this.words.text[i], !!this.words.blockEnd[i], !!this.ends[i]) : 1) * (this.effort?.[i] ?? 1);
  /** `effort` is the share of time each word gets for its sentence, see sentenceEffort. */
  constructor(private words: FlatWords, private pauses: boolean, private effort?: Float32Array) {
    this.ends = sentenceEnds(words);
    let sum = 0;
    for (let i = 0; i < words.text.length; i++) sum += this.weight(i);
    this.average = words.text.length ? sum / words.text.length || 1 : 1;
  }
  duration(from: number, to: number, wpm: number): number {
    const per = 60000 / wpm;
    let sum = 0;
    for (let i = from; i < to; i++) sum += this.weight(i);
    return (per * sum) / this.average;
  }
}

export function sentenceStart(words: FlatWords, i: number): number {
  let s = Math.min(i, words.text.length - 1);
  const ends = sentenceEnds(words);
  while (s > 0 && !ends[s - 1]) s--;
  return Math.max(s, 0);
}
/** Start of this sentence, or of the one before when already near the start. */
export function previousSentence(words: FlatWords, i: number): number {
  const s = sentenceStart(words, i);
  return i - s > 3 || s === 0 ? s : sentenceStart(words, s - 1);
}
export function nextSentence(words: FlatWords, i: number): number {
  const last = words.text.length - 1;
  let s = i;
  const ends = sentenceEnds(words);
  while (s < last && !ends[s]) s++;
  return Math.min(s + 1, last);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return 'under a minute';
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
