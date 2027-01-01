/** Lower case without accents, so that "bronte" finds Brontë and "istanbul" İstanbul. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ı/g, 'i').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

/** Whether every word of a search is somewhere in the text. */
export function matches(query: string, ...text: string[]): boolean {
  const all = fold(text.join(' '));
  return fold(query).split(/\s+/).every((w) => all.includes(w));
}

const ROMAN = /^(?=[IVXLCDM]{2,}[.:]?$)M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})[.:]?$/;
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'the', 'to', 'with']);
const NUMBERED = /^(chapter|part|book|volume|section|act|scene|letter|bölüm|kısım|cilt|chapitre|kapitel)\s+(\S+?)[.:]?(?:\s*[-–—:·]\s*|\s+)(?=\S)/iu;

/** Chapter names in capitals read better in normal case: "Chapter XI · The Insurrection in Bulgaria". */
export function chapterName(title: string, lang = 'en'): string {
  let t = title.trim();
  if (!/\p{Ll}/u.test(t) && (t.match(/\p{Lu}/gu)?.length ?? 0) > 3) {
    const english = !lang || /^en/i.test(lang);
    const local = (() => { try { return Intl.getCanonicalLocales(lang)[0]; } catch { return undefined; } })();
    let fresh = true;
    t = t.split(/(\s+|[-–—])/).map((w) => {
      if (!/\p{L}/u.test(w)) return w;
      const start = fresh;
      fresh = /[.:!?]["'”’]?$/.test(w);
      if (ROMAN.test(w)) { fresh = true; return w; }
      const low = w.toLocaleLowerCase(local);
      if (english && !start && SMALL.has(low)) return low;
      return low.replace(/\p{L}/u, (c) => c.toLocaleUpperCase(local));
    }).join('');
  }
  return t.replace(NUMBERED, (_m, kind: string, n: string) => `${kind} ${n} · `);
}
