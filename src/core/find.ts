import { countWords, wordSpans, type Block, type BookContent } from './model';
import { fold } from './text';

/** A match in the book: its first word, where it is inside the words, and the text around it. */
export interface Match { word: number; last: number; from: number; to: number; before: string; text: string; after: string }

interface Piece { block: Block; start: number; folded: string }

/** All text of a book, ready to be searched. */
export class Finder {
  private pieces: Piece[] = [];
  constructor(content: BookContent) {
    for (const s of content.sections) {
      let at = s.start;
      for (const block of s.blocks) {
        const n = countWords(block.t);
        if (n) this.pieces.push({ block, start: at, folded: fold(block.t).replace(/\s/g, ' ') });
        at += n;
      }
    }
  }

  find(query: string, limit = 300): { matches: Match[]; more: boolean } {
    const q = fold(query).trim().replace(/\s+/g, ' ');
    const matches: Match[] = [];
    if (q.length < 2) return { matches, more: false };
    for (const { block, start, folded } of this.pieces) {
      let i = folded.indexOf(q);
      if (i < 0) continue;
      // Folding can change lengths, so note which letter each folded one came from.
      const origin: number[] = [];
      let at = 0;
      for (const c of block.t) { for (let k = fold(c).length; k > 0; k--) origin.push(at); at += c.length; }
      origin.push(at);
      const spans = wordSpans(block.t);
      for (; i >= 0; i = folded.indexOf(q, i + q.length)) {
        if (matches.length >= limit) return { matches, more: true };
        const from = origin[i], to = origin[Math.min(i + q.length, origin.length - 1)];
        const word = Math.max(0, spans.findIndex((s) => s.end > from));
        let last = word;
        while (last + 1 < spans.length && spans[last + 1].start < to) last++;
        const a = block.t.slice(0, from), b = block.t.slice(to);
        matches.push({
          word: start + word, last: start + last, from: from - spans[word].start, to: to - spans[last].start,
          before: (a.length > 36 ? '…' : '') + (a.length > 36 ? a.slice(-36).replace(/^\S*\s/, '') : a),
          text: block.t.slice(from, to),
          after: (b.length > 44 ? b.slice(0, 44).replace(/\s\S*$/, '') : b) + (b.length > 44 ? '…' : ''),
        });
      }
    }
    return { matches, more: false };
  }
}
