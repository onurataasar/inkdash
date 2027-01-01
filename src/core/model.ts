/**
 * The book model every format is converted to. Both reading modes, and later
 * text to speech, address a place in a book by one number: the word index.
 */
export type Format = 'epub' | 'pdf' | 'txt';
export type BlockKind = 'p' | 'h1' | 'h2' | 'h3' | 'quote' | 'li' | 'pre' | 'img' | 'hr';
/** Styled character range inside a block: i italic, b bold, s superscript note mark. */
export type Mark = [start: number, end: number, style: 'i' | 'b' | 's'];

/**
 * A link on a character range. It leads to a word of the book, to an address
 * outside it, or, as `text:…`, to a note that is not part of the book's text.
 */
export type Link = [start: number, end: number, to: number | string];

/** Rises when books are read in more detail than before, so that older ones are read again. */
export const CONTENT_VERSION = 2;

export interface Block {
  k: BlockKind;
  t: string;
  m?: Mark[];
  l?: Link[];
  /** Number of a numbered list's item. */
  n?: number;
  /** Asset name, for images. */
  src?: string;
}
/** A run of blocks that the page mode lays out in one go. */
export interface Section { blocks: Block[]; start: number; words: number }
export interface TocEntry { title: string; depth: number; word: number }

export interface BookContent {
  sections: Section[];
  toc: TocEntry[];
  words: number;
  v?: number;
  /** PDF only: word index at which each page starts. */
  pageStarts?: number[];
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  format: Format;
  lang?: string;
  words: number;
  pages?: number;
  cover?: string;
  addedAt: number;
  /** Last change on this device; lets a later sync pick the newer record. */
  updatedAt: number;
  openedAt?: number;
  /** Word index the reader is at. */
  position: number;
  /** Word at which the book itself begins, after notes about the file. */
  start?: number;
  /** PDF page last shown; needed because scanned pages have no words. */
  page?: number;
  finished?: boolean;
  /** Chapter list the reader chose: the book's own, or one made from the text. */
  contents?: 'book' | 'text';
  /** Title of the chapter at `position`, for the library. */
  chapter?: string;
}

export interface Asset { name: string; data: Uint8Array }
export interface ParsedBook {
  title: string;
  author: string;
  lang?: string;
  content: BookContent;
  assets: Asset[];
  cover?: Asset;
}

/** An import problem whose message is meant for the reader. */
export class ImportError extends Error {}

/** Words end at white space or after a long dash ("yes—but" is two words). */
const WORD = /—*[^\s—]+—*|—+/g;

export interface WordSpan { start: number; end: number }
export function wordSpans(text: string): WordSpan[] {
  const out: WordSpan[] = [];
  for (const m of text.matchAll(WORD)) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}
export function countWords(text: string): number {
  let n = 0;
  for (const _ of text.matchAll(WORD)) n++;
  return n;
}

const SECTION_WORDS = 4000;

/** Collects blocks and assigns word indexes, splitting very long chapters. */
export class ContentBuilder {
  private sections: Section[] = [];
  private cur: Section = { blocks: [], start: 0, words: 0 };
  words = 0;
  toc: TocEntry[] = [];

  add(block: Block) {
    if (this.cur.words >= SECTION_WORDS) this.breakSection();
    const n = countWords(block.t);
    this.cur.blocks.push(block);
    this.cur.words += n;
    this.words += n;
  }
  breakSection() {
    if (this.cur.blocks.length) this.sections.push(this.cur);
    this.cur = { blocks: [], start: this.words, words: 0 };
  }
  mark(title: string, depth = 0) {
    this.toc.push({ title: title.replace(/\s+/g, ' ').trim(), depth, word: this.words });
  }
  finish(): BookContent {
    this.breakSection();
    return { sections: this.sections, toc: this.toc, words: this.words };
  }
}

export interface FlatWords {
  text: string[];
  /** 1 when the word is the last one of its block. */
  blockEnd: Uint8Array;
}

/** All words in reading order, without footnote numbers, for the fast mode. */
export function flattenWords(content: BookContent): FlatWords {
  const text: string[] = [];
  const ends: number[] = [];
  for (const s of content.sections) {
    for (const b of s.blocks) {
      const notes = b.m?.filter((m) => m[2] === 's') ?? [];
      for (const w of wordSpans(b.t)) {
        let str = b.t.slice(w.start, w.end);
        if (notes.some((n) => n[0] < w.end && n[1] > w.start)) {
          str = [...Array(w.end - w.start).keys()]
            .filter((i) => !notes.some((n) => n[0] <= w.start + i && n[1] > w.start + i))
            .map((i) => b.t[w.start + i]).join('');
        }
        text.push(str);
      }
      if (text.length) ends.push(text.length - 1);
    }
  }
  const blockEnd = new Uint8Array(text.length);
  for (const e of ends) blockEnd[e] = 1;
  return { text, blockEnd };
}

export function sectionAt(content: BookContent, word: number): number {
  const s = content.sections;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid].start <= word) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Word index at which the chapter of `word` ends. */
export function chapterEnd(content: BookContent, word: number): number {
  return content.toc.find((t) => t.word > word)?.word ?? content.words;
}

export function tocAt(content: BookContent, word: number): number {
  let found = -1;
  content.toc.forEach((t, i) => { if (t.word <= word) found = i; });
  return found;
}
