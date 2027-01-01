import { countWords, type BookContent, type TocEntry } from './model';
import { fold } from './text';
import { isHeading } from './headings';

const ROMAN = /^(?=[IVXLC])(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})\.?$/;
const DIGITS = /^\d{1,3}\.?$/;
const value = (t: string): number => {
  if (DIGITS.test(t)) return parseInt(t, 10);
  const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  return [...t.replace('.', '')].reduce((n, c, i, all) => n + (v[c] < (v[all[i + 1]] ?? 0) ? -v[c] : v[c]), 0);
};

interface Line { t: string; word: number; n: number; kind: 'tag' | 'name' | 'number' | 'listed' | null; small: boolean }

/**
 * A chapter list made from the text, for books whose own list is missing or
 * useless. It looks for headings, lines such as "Birinci Bölüm" or "Chapter 3",
 * numbers that count up, and lines that a contents page at the front names.
 */
export function contentsFromText(content: BookContent): TocEntry[] {
  const lines: Line[] = [];
  let at = 0;
  for (const s of content.sections) {
    for (const b of s.blocks) {
      const n = countWords(b.t), t = b.t.replace(/\s+/g, ' ').trim();
      if (n) {
        const short = n <= 14 && t.length <= 90;
        const kind = !short ? null : b.k === 'h1' || b.k === 'h2' || b.k === 'h3' ? 'tag' : b.k !== 'p' ? null : isHeading(t) ? 'name' : ROMAN.test(t) || DIGITS.test(t) ? 'number' : null;
        lines.push({ t, word: at, n, kind, small: b.k === 'h3' });
      }
      at += n;
    }
  }
  if (!lines.length) return [];

  // A contents page: short lines near the front that stand alone again later.
  const clean = (t: string) => fold(t).replace(/[.\s…·_]*\d*$/, '').trim();
  const front = new Map<string, number>();
  for (const l of lines) {
    if (l.word > Math.min(4000, content.words * 0.1)) break;
    const c = clean(l.t);
    if (l.n <= 14 && c.length >= 3 && !front.has(c) && !/[,;]$/.test(l.t)) front.set(c, l.word);
  }
  const again = lines.filter((l) => l.n <= 14 && !l.kind && front.has(clean(l.t)) && l.word > front.get(clean(l.t))!);
  const times = new Map<string, number>();
  for (const l of again) times.set(clean(l.t), (times.get(clean(l.t)) ?? 0) + 1);
  const once = again.filter((l) => times.get(clean(l.t)) === 1); // Running page titles repeat.
  if (once.length >= 3) for (const l of once) l.kind = 'listed';

  // Numbers alone are chapters only if they count up with real text between them.
  const numbers = lines.filter((l) => l.kind === 'number');
  const chain: Line[] = [];
  for (const l of numbers) {
    const v = value(l.t), last = chain.at(-1);
    if (v === 1 && (!last || l.word - last.word > 200)) chain.push(l);
    else if (last && v === value(last.t) + 1) chain.push(l);
  }
  const gaps = chain.slice(1).map((l, i) => l.word - chain[i].word).sort((a, b) => a - b);
  const real = new Set(chain.length >= 3 && gaps[gaps.length >> 1] >= 500 ? chain : []);
  for (const l of numbers) if (!real.has(l)) l.kind = null;

  // Small headings are left out when there are enough large ones.
  if (lines.filter((l) => l.kind && !(l.kind === 'tag' && l.small)).length >= 5) {
    for (const l of lines) if (l.kind === 'tag' && l.small) l.kind = null;
  }

  // Headings with nothing between them are one title, or a contents page when there are many.
  const out: TocEntry[] = [], listed = new Set<TocEntry>();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].kind) continue;
    const run = [lines[i]];
    while (lines[i + 1]?.kind) run.push(lines[++i]);
    const used = run.length > 3 ? run.slice(-1) : run;
    out.push({ title: used.map((l) => l.t).join(' · ').replace(/[.:]? · /g, ' · '), depth: 0, word: used[0].word });
    if (run.length > 3) listed.add(out.at(-1)!);
  }
  // Lines left of a contents page come again at the real chapter.
  const name = (t: TocEntry) => fold(t.title).split(/[\s.:]+/, 2).join(' ');
  const final = new Map(out.map((t, i) => [name(t), i]));
  return out.filter((t, i) => final.get(name(t)) === i || !(listed.has(t) || (out[i + 1]?.word ?? Infinity) - t.word < 60));
}

/** Whether a book's own chapter list is missing or says next to nothing about a book this long. */
export function poorContents(content: BookContent): boolean {
  const places = new Set(content.toc.map((t) => t.word)).size;
  return content.words > 10_000 && (places <= 2 || (places <= 4 && content.words / places > 60_000));
}
