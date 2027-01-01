import type { FlatWords } from './model';

export const MIN_WPM = 100;
export const MAX_WPM = 1000;
export const WPM_STEP = 25;

const SENTENCE_END = /[.!?…]["'”’»)\]]*$/;
const CLAUSE_END = /[,;:–—]["'”’»)\]]*$/;
const ABBREVIATION = /^["'“‘(]*(?:mr|mrs|ms|dr|prof|st|vs|no|sr|jr|e\.g|i\.e|dr|sn|av|bkz|[a-z])\.$/i;

export function endsSentence(word: string): boolean {
  return SENTENCE_END.test(word) && !ABBREVIATION.test(word);
}

const letters = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').length;

/** Relative time a word needs: long words and punctuation get longer. */
export function wordWeight(word: string, blockEnd: boolean): number {
  const n = letters(word);
  if (n === 0 && !blockEnd) return word ? 0.5 : 0;
  let w = 1;
  if (n > 7) w += Math.min(0.1 * (n - 7), 0.9);
  if (endsSentence(word)) w += 1.1;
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
  const MAX_CHARS = 22;
  let end = i + 1;
  let chars = words.text[i]?.length ?? 0;
  while (end < words.text.length && end - i < size) {
    const prev = words.text[end - 1];
    if (words.blockEnd[end - 1] || endsSentence(prev) || CLAUSE_END.test(prev)) break;
    chars += 1 + words.text[end].length;
    if (chars > MAX_CHARS) break;
    end++;
  }
  return end;
}

/** Splits a group into the part before the focus letter, the letter, the rest. */
export function splitAtFocus(group: string[]): [string, string, string] {
  const text = group.join(' ');
  let at: number;
  if (group.length === 1) at = focusIndex(text);
  else {
    // Focus the word that covers a point just left of the group's middle.
    const target = text.length * 0.4;
    let pos = 0, pick = 0, pickPos = 0;
    group.forEach((w, i) => {
      if (pos <= target) { pick = i; pickPos = pos; }
      pos += w.length + 1;
    });
    at = pickPos + focusIndex(group[pick]);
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
  constructor(private words: FlatWords, private pauses: boolean) {
    let sum = 0;
    for (let i = 0; i < words.text.length; i++) sum += wordWeight(words.text[i], !!words.blockEnd[i]);
    this.average = words.text.length ? sum / words.text.length || 1 : 1;
  }
  duration(from: number, to: number, wpm: number): number {
    const per = 60000 / wpm;
    if (!this.pauses) return per * (to - from);
    let sum = 0;
    for (let i = from; i < to; i++) sum += wordWeight(this.words.text[i], !!this.words.blockEnd[i]);
    return (per * sum) / this.average;
  }
}

export function sentenceStart(words: FlatWords, i: number): number {
  let s = Math.min(i, words.text.length - 1);
  while (s > 0 && !words.blockEnd[s - 1] && !endsSentence(words.text[s - 1])) s--;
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
  while (s < last && !words.blockEnd[s] && !endsSentence(words.text[s])) s++;
  return Math.min(s + 1, last);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return 'under a minute';
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
