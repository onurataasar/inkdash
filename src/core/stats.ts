/** What was read on each day, by local date (YYYY-MM-DD). */
export type Reading = Record<string, { words: number; ms: number }>;

/** A day counts for the streak from this many words. */
export const STREAK_WORDS = 100;

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const before = (d: Date, days = 1) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - days);

/**
 * Time to count for a page of `words` that was open for `ms`, or 0 if it was
 * only leafed through. A page left open counts at a slow reading speed at most.
 */
export function pageTime(words: number, ms: number): number {
  if (words <= 0 || (words / ms) * 60000 > 1200) return 0;
  return Math.min(ms, (words / 100) * 60000);
}

export function summarize(reading: Reading, today = new Date(), span = 30) {
  let words = 0, ms = 0;
  for (const d of Object.values(reading)) { words += d.words; ms += d.ms; }
  const counts = (d: Date) => (reading[dayKey(d)]?.words ?? 0) >= STREAK_WORDS;

  // Today does not break a streak until it is over.
  let day = counts(today) ? today : before(today);
  let streak = 0;
  while (counts(day)) { streak++; day = before(day); }

  let best = 0, run = 0, last = '';
  for (const key of Object.keys(reading).filter((k) => reading[k].words >= STREAK_WORDS).sort()) {
    const [y, m, d] = key.split('-').map(Number);
    run = dayKey(new Date(y, m - 1, d - 1)) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = key;
  }
  const days = Array.from({ length: span }, (_, i) => {
    const date = before(today, span - 1 - i);
    return { date, ...(reading[dayKey(date)] ?? { words: 0, ms: 0 }) };
  });
  return { words, ms, wpm: ms ? Math.round(words / (ms / 60000)) : 0, streak, best, days };
}
