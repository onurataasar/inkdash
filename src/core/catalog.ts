import { fold } from './text';
import type { Text } from '../text/en';

/** A book in Project Gutenberg's catalogue. */
export interface FreeBook { id: number; title: string; author: string; lang: string }

/** Reads CSV with quoted fields, which may hold commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], i = 0;
  while (i < text.length) {
    let field = '';
    if (text[i] === '"') {
      for (i++; ;) {
        const q = text.indexOf('"', i);
        if (q < 0) { field += text.slice(i); i = text.length; break; }
        field += text.slice(i, q);
        i = q + 1;
        if (text[i] !== '"') break;
        field += '"';
        i++;
      }
    } else {
      const start = i;
      while (i < text.length && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') i++;
      field = text.slice(start, i);
    }
    row.push(field);
    if (text[i] === ',') { i++; if (i === text.length) row.push(''); continue; }
    if (text[i] === '\r') i++;
    if (text[i] === '\n') i++;
    rows.push(row);
    row = [];
  }
  return rows;
}

/** "Austen, Jane, 1775-1817; Brock, C. E., 1870-1938 [Illustrator]" becomes "Jane Austen". */
export function authorName(authors: string): string {
  return authors.split(';').map((a) => a.trim()).filter((a) => a && !/\[[^\]]+\]$/.test(a)).slice(0, 2).map((a) => {
    const parts = a.split(',').map((x) => x.trim()).filter((x) => !/\d/.test(x));
    return parts.length > 1 ? `${parts[1].replace(/\s*\(.*\)/, '')} ${parts[0]}${parts[2] ? `, ${parts[2]}` : ''}` : parts[0] ?? '';
  }).filter(Boolean).join(', ');
}

export function readCatalog(csv: string): FreeBook[] {
  const [head, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ''));
  const at = (name: string) => {
    const i = head?.indexOf(name) ?? -1;
    if (i < 0) throw new Error(`The catalogue has no column ${name}`);
    return i;
  };
  const id = at('Text#'), type = at('Type'), title = at('Title'), lang = at('Language'), authors = at('Authors');
  return rows.filter((r) => r[type] === 'Text' && Number(r[id]) > 0).map((r) => ({
    id: Number(r[id]), title: r[title].replace(/\s*[\r\n]+\s*/g, ': ').replace(/\s+/g, ' ').trim(),
    author: authorName(r[authors] ?? ''), lang: (r[lang] ?? '').split(';')[0].trim(),
  }));
}

interface Entry { book: FreeBook; title: string; main: string; author: string; titleWords: Set<string>; authorWords: Set<string> }
const split = (s: string) => s.split(/[^\p{L}\p{N}']+/u).filter(Boolean);

/** The catalogue, ready to be searched. Whole words come before parts of words. */
export class Catalog {
  private entries: Entry[];
  private byId: Map<number, FreeBook>;
  constructor(readonly books: FreeBook[]) {
    this.entries = books.map((book) => {
      const title = fold(book.title), author = fold(book.author);
      return { book, title, main: title.split(/[:;]/)[0].trim(), author, titleWords: new Set(split(title)), authorWords: new Set(split(author)) };
    });
    this.byId = new Map(books.map((b) => [b.id, b]));
  }
  get(id: number) { return this.byId.get(id); }

  search(query: string, limit = 60): FreeBook[] {
    const q = fold(query).trim().replace(/\s+/g, ' ');
    const words = split(q);
    if (!words.length) return [];
    const found: { book: FreeBook; score: number }[] = [];
    for (const e of this.entries) {
      if (!words.every((w) => e.title.includes(w) || e.author.includes(w))) continue;
      const inTitle = (w: string) => e.titleWords.has(w), inAuthor = (w: string) => e.authorWords.has(w);
      const starts = (w: string) => [...e.titleWords, ...e.authorWords].some((x) => x.startsWith(w));
      const score = e.main === q || e.title === q || e.main === `the ${q}` ? 0
        : words.every(inAuthor) ? 1
        : words.every(inTitle) ? (e.title.startsWith(q) ? 2 : 3)
        : words.every((w) => inTitle(w) || inAuthor(w)) ? 4
        : words.every(starts) ? 5 : 6;
      found.push({ book: e.book, score });
    }
    // The oldest entries are mostly the well-known works, so they come first.
    return found.sort((a, b) => a.score - b.score || a.book.id - b.book.id).slice(0, limit).map((f) => f.book);
  }

  /** Recommended books. A number that turns out to be another book is left out. */
  shelves(): Shelf[] {
    return SHELVES.map(([name, list]) => ({
      name,
      books: list.flatMap(([id, word]) => { const b = this.byId.get(id); return b && fold(`${b.title} ${b.author}`).includes(word) ? [b] : []; }),
    })).filter((s) => s.books.length);
  }
}

export type ShelfName = keyof Text['free']['shelves'];
export interface Shelf { name: ShelfName; books: FreeBook[] }
/** Well-known books, by Project Gutenberg number, each with a word its title or author must have. */
const SHELVES: [ShelfName, [number, string][]][] = [
  ['start', [[1342, 'prejudice'], [84, 'frankenstein'], [1661, 'sherlock'], [11, 'wonderland'], [64317, 'gatsby'], [345, 'dracula'], [174, 'dorian'], [5200, 'metamorphosis']]],
  ['adventure', [[35, 'time machine'], [36, 'war of the worlds'], [120, 'treasure island'], [164, 'twenty thousand'], [103, 'eighty days'], [1184, 'monte cristo'], [2701, 'moby'], [215, 'call of the wild']]],
  ['mystery', [[2852, 'baskervilles'], [43, 'jekyll'], [209, 'turn of the screw'], [2147, 'poe'], [155, 'moonstone'], [583, 'woman in white'], [175, 'phantom'], [863, 'styles']]],
  ['novels', [[2554, 'crime and punishment'], [98, 'two cities'], [1260, 'jane eyre'], [768, 'wuthering'], [1399, 'karenina'], [1400, 'great expectations'], [28054, 'karamazov'], [145, 'middlemarch']]],
  ['ideas', [[2680, 'meditations'], [132, 'art of war'], [1232, 'prince'], [1497, 'republic'], [205, 'walden'], [1998, 'zarathustra'], [4363, 'beyond good'], [3207, 'leviathan']]],
  ['all', [[16, 'peter pan'], [55, 'oz'], [236, 'jungle book'], [113, 'secret garden'], [45, 'green gables'], [514, 'little women'], [74, 'sawyer'], [2591, 'grimm']]],
];
