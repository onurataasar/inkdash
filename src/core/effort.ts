import type { FlatWords } from './model';
import { sentenceEnds } from './rsvp';
import { fold } from './text';

/**
 * How much longer or shorter each word should stay because its sentence is
 * hard or easy, from 0.78 to 1.35. It is measured against the rest of the same
 * book, without a word list, so it works in any language: a sentence is hard
 * when it is long, broken up by commas, and full of long words or words that
 * are rare in the book.
 */
export function sentenceEffort(words: FlatWords): Float32Array {
  const ends = sentenceEnds(words), n = words.text.length, out = new Float32Array(n).fill(1);
  // The first letters stand for the stem, so that "kitap" and "kitaplardan" count as one.
  const stems = words.text.map((w) => fold(w).replace(/[^\p{L}\p{N}]/gu, '')), key = (w: string) => w.slice(0, 5);
  const times = new Map<string, number>();
  for (const s of stems) if (s) times.set(key(s), (times.get(key(s)) ?? 0) + 1);

  const parts: { from: number; to: number; of: number[] }[] = [];
  for (let from = 0; from < n;) {
    let to = from + 1;
    while (to < n && !ends[to - 1]) to++;
    let count = 0, letters = 0, rare = 0, breaks = 0;
    for (let i = from; i < to; i++) {
      if (!stems[i]) continue;
      count++;
      letters += Math.min(stems[i].length, 16);
      rare += Math.log(n / times.get(key(stems[i]))!);
      if (/[,;:()–—]/.test(words.text[i])) breaks++;
    }
    if (count) parts.push({ from, to, of: [Math.log(Math.min(count, 60)), letters / count, rare / count, Math.min(breaks, 6)] });
    from = to;
  }
  if (parts.length < 20) return out; // Too little text to compare with.

  const weight = [0.3, 0.25, 0.3, 0.15];
  const spread = weight.map((_, k) => {
    const mean = parts.reduce((s, p) => s + p.of[k], 0) / parts.length;
    return { mean, dev: Math.sqrt(parts.reduce((s, p) => s + (p.of[k] - mean) ** 2, 0) / parts.length) || 1 };
  });
  for (const p of parts) {
    // Very short sentences say little about themselves, so they stay near the middle.
    const sure = Math.min(1, (p.to - p.from) / 6);
    const score = weight.reduce((s, w, k) => s + w * ((p.of[k] - spread[k].mean) / spread[k].dev), 0) * sure;
    out.fill(Math.min(1.35, Math.max(0.78, Math.exp(score * 0.3))), p.from, p.to);
  }
  return out;
}
