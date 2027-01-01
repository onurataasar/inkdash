import { expect, it } from 'vitest';
import { COLS, lineOf, mapBook, wordAt } from '../src/core/minimap';
import { ContentBuilder } from '../src/core/model';

it('lays the book out in tiny lines that lead back to every word', () => {
  const b = new ContentBuilder();
  b.add({ k: 'h1', t: 'Chapter One' });
  b.add({ k: 'img', t: '', src: 'i0.png' });
  for (let i = 0; i < 40; i++) b.add({ k: 'p', t: `${'some words of a story '.repeat(i + 1)}${i === 7 ? 'x'.repeat(200) : ''}` });
  const c = b.finish(), m = mapBook(c);
  expect(m.kind.filter((k) => k === 'picture').length).toBe(14);
  for (let r = 0; r < m.runs.length; r += 2) expect(m.runs[r] + m.runs[r + 1]).toBeLessThanOrEqual(COLS);
  for (let w = 0; w < c.words; w++) {
    const l = lineOf(m, w), i = w - m.word[l];
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan((m.from[l + 1] - m.from[l]) / 2 || 1);
    if (m.kind[l] === 'text') expect(wordAt(m, l, m.runs[m.from[l] + 2 * i])).toBe(w);
  }
});
