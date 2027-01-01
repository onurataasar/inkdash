import { countWords, type BookContent } from './model';

const MARKER = /^\s*\*{3}\s*START OF TH(?:E|IS) PROJECT GUTENBERG/i;
const FRONT = /^(?:the )?(?:project gutenberg|full project|contents|table of contents|list of|illustrations|transcriber|copyright|title ?page|cover|colophon|dedication|advertisement|books by|by the same author|other books|index)/i;

/**
 * The word at which a Project Gutenberg book really begins, after the licence
 * notes, lists and title pages. Returns 0 for any other book.
 */
export function gutenbergStart(content: BookContent, title = ''): number {
  let at = 0, marker = -1;
  for (const s of content.sections) {
    for (const b of s.blocks) {
      const n = countWords(b.t);
      at += n;
      if (MARKER.test(b.t)) { marker = at; break; }
    }
    if (marker >= 0 || at > 5000) break;
  }
  if (marker < 0) return 0;
  const name = title.toLowerCase().split(/[:;]/)[0].trim();
  // The first real chapter, unless the chapter list only starts far into the book.
  const first = content.toc.find((t, i) => {
    const end = content.toc.slice(i + 1).find((x) => x.word > t.word)?.word ?? content.words;
    const own = t.title.toLowerCase().replace(/^the project gutenberg e-?book of /, '');
    return t.word >= marker && end - t.word >= 120 && !FRONT.test(t.title) && !(name && own.startsWith(name));
  });
  if (first && first.word - marker < Math.max(4000, content.words * 0.1)) return first.word;
  return Math.min(marker, Math.max(0, content.words - 1));
}
