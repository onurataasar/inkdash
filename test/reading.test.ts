import { expect, it } from 'vitest';
import { ContentBuilder, flattenWords } from '../src/core/model';
import { makeNote, sentenceRange, toggleNote, wordBeforeReaction } from '../src/core/notes';
import { pageTime, summarize } from '../src/core/stats';

const b = new ContentBuilder();
b.add({ k: 'p', t: 'One two three. Four five six. Seven eight.' });
const words = flattenWords(b.finish());

it('finds the sentence, also the last one', () => {
  expect(sentenceRange(words, 4)).toEqual([3, 6]);
  expect(sentenceRange(words, 7)).toEqual([6, 8]);
  expect(makeNote(words, 'sentence', [6, 8], '').text).toBe('Seven eight.');
});
it('allows for reaction time', () => {
  expect(wordBeforeReaction(100, 600)).toBe(94);
  expect(wordBeforeReaction(2, 600)).toBe(0);
});
it('saves once and removes on the second press', () => {
  const a = toggleNote([], makeNote(words, 'sentence', [0, 3], ''));
  expect(a.added).toBe(true);
  expect(toggleNote(a.notes, makeNote(words, 'sentence', [0, 3], '')).notes).toEqual([]);
  const m = toggleNote([], makeNote(words, 'bookmark', [3, 6], '', 4));
  expect(toggleNote(m.notes, makeNote(words, 'bookmark', [3, 6], '', 5)).added).toBe(false);
  expect(toggleNote(m.notes, makeNote(words, 'bookmark', [6, 8], '', 6)).added).toBe(true);
});
it('counts streaks over month ends and keeps today open', () => {
  const day = (w: number) => ({ words: w, ms: 60000 });
  const r = { '2026-12-20': day(200), '2026-12-29': day(300), '2026-12-30': day(300), '2026-12-31': day(300), '2027-01-01': day(20) };
  const s = summarize(r, new Date(2027, 0, 1, 12));
  expect(s).toMatchObject({ streak: 3, best: 3, words: 1120, wpm: 224 });
  expect(s.days.length).toBe(30);
  expect(s.days.at(-1)!.words).toBe(20);
  expect(summarize(r, new Date(2027, 0, 3)).streak).toBe(0);
});
it('ignores leafing and caps idle pages', () => {
  expect(pageTime(300, 2000)).toBe(0);
  expect(pageTime(300, 60000)).toBe(60000);
  expect(pageTime(300, 3600000)).toBe(180000);
});
