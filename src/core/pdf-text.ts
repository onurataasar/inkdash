import { ContentBuilder, countWords, type Block, type BookContent } from './model';

export interface PdfItem { str: string; transform: number[]; width: number; height: number; hasEOL?: boolean }
export interface Line { text: string; x: number; right: number; y: number; size: number }

const spaced = (s: string) => s.replace(/\s+/g, ' ');

/** Joins the text pieces of a page to lines, in the order the PDF draws them. */
export function toLines(items: PdfItem[]): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  const push = () => { if (cur && cur.text.trim()) lines.push({ ...cur, text: spaced(cur.text).trim() }); cur = null; };
  for (const it of items) {
    if (!it.str) { if (it.hasEOL) push(); continue; }
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    const x = it.transform[4], y = it.transform[5];
    const line: Line | null = cur;
    if (line) {
      const l = line as Line;
      const gap = x - l.right;
      // Superscripts sit a little off the line, so allow half a line of difference.
      if (Math.abs(y - l.y) > 0.55 * Math.max(size, l.size) || gap < -2 * size || gap > 6 * size) push();
      else {
        if (gap > 0.15 * size && !/\s$/.test(l.text) && !/^\s/.test(it.str)) l.text += ' ';
        l.text += it.str;
        l.right = Math.max(l.right, x + it.width);
        if (it.str.trim().length > 2) l.size = Math.max(l.size, size);
      }
    }
    if (!cur) cur = { text: it.str, x, right: x + it.width, y, size };
    if (it.hasEOL) push();
  }
  push();
  return lines;
}

const median = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0);
const pattern = (s: string) => s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
const isPageNumber = (s: string) => /^[\s\-–—|]*(?:(?:page|sayfa)\s*)?(?:\d{1,4}|[ivxlc]{1,7})(?:\s*(?:of|\/)\s*\d+)?[\s\-–—|]*$/i.test(s);

/** Removes running headers, footers and page numbers. */
export function dropPageFurniture(pages: Line[][]): Line[][] {
  const edges = pages.map((lines) => {
    const byY = [...lines].sort((a, b) => b.y - a.y);
    return new Set([...byY.slice(0, 2), ...byY.slice(-2)]);
  });
  const seen = new Map<string, number>();
  for (const set of edges) for (const p of new Set([...set].map((l) => pattern(l.text)))) seen.set(p, (seen.get(p) ?? 0) + 1);
  const limit = Math.max(3, pages.length * 0.08);
  return pages.map((lines, i) => lines.filter((l) => {
    if (!edges[i].has(l) || l.text.length > 120) return true;
    return !(isPageNumber(l.text) || (seen.get(pattern(l.text)) ?? 0) >= limit);
  }));
}

const ENDS = /[.!?…:]["'”’»)\]]*$/;

export function buildPdfContent(rawPages: Line[][], outline: { title: string; depth: number; page: number }[]): BookContent {
  const pages = dropPageFurniture(rawPages);
  const all = pages.flat();
  // Body size is the size most characters are set in.
  const sizes = new Map<number, number>();
  for (const l of all) { const s = Math.round(l.size * 2) / 2; sizes.set(s, (sizes.get(s) ?? 0) + l.text.length); }
  const body = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  const leads: number[] = [];
  for (const p of pages) for (let i = 1; i < p.length; i++) { const d = p[i - 1].y - p[i].y; if (d > 0 && d < body * 3) leads.push(d); }
  const lead = median(leads) || body * 1.2;

  const b = new ContentBuilder();
  const pageStarts: number[] = [];
  const chapterPages = new Set(outline.map((o) => o.page));
  let text = '';
  let size = body;
  let prev: Line | null = null;

  const flush = () => {
    if (text) {
      const heading = size > body * 1.18 && text.length < 160;
      const block: Block = { k: heading ? (size > body * 1.5 ? 'h1' : 'h2') : 'p', t: text };
      b.add(block);
    }
    text = '';
  };
  const append = (t: string) => {
    if (!text) text = t;
    else if (/\p{Ll}[-\u00ad‐]$/u.test(text) && /^\p{Ll}/u.test(t)) text = text.slice(0, -1) + t;
    else text += ' ' + t;
  };

  pages.forEach((lines, p) => {
    if (chapterPages.has(p)) { flush(); b.breakSection(); prev = null; }
    pageStarts.push(b.words + countWords(text));
    const right = Math.max(0, ...lines.map((l) => l.right));
    lines.forEach((l, i) => {
      const last = prev as Line | null;
      if (last && text) {
        const samePage = i > 0;
        const down = last.y - l.y;
        const ended = ENDS.test(text);
        const resized = Math.abs(l.size - last.size) > body * 0.15;
        const flows = !samePage || down < 0 || down > lead * 6; // new page or new column
        const indented = l.x - last.x > body * 0.7 && l.x - last.x < body * 5;
        const short = last.right < right - body * 5;
        const split = resized
          || (!flows && down > lead * 1.45 * Math.max(1, l.size / body))
          || (ended && (flows ? indented || short || /^\p{Lu}/u.test(l.text) && short : indented || (short && down > lead * 0.5)))
          || /^[•▪◦‣]\s/.test(l.text);
        if (split) flush();
      }
      if (!text) size = l.size;
      append(l.text);
      prev = l;
    });
  });
  flush();

  const content = b.finish();
  content.pageStarts = pageStarts;
  content.toc = outline.map((o) => ({ title: o.title.replace(/\s+/g, ' ').trim(), depth: o.depth, word: pageStarts[o.page] ?? 0 }))
    .sort((x, y) => x.word - y.word);
  return content;
}

export function pageOf(content: BookContent, word: number): number {
  // Pages without text share their start with the next one: a cover stays page 0.
  if (word === 0) return 0;
  const s = content.pageStarts ?? [0];
  let page = 0;
  for (let i = 0; i < s.length && s[i] <= word; i++) page = i;
  return page;
}
