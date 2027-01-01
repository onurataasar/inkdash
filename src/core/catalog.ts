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

/** Lower case without accents, so that "bronte" finds Brontë and "istanbul" İstanbul. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ı/g, 'i').replace(/[’‘]/g, "'");

export function searchCatalog(books: FreeBook[], query: string, limit = 50): FreeBook[] {
  const q = fold(query).trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found: { book: FreeBook; score: number }[] = [];
  for (const book of books) {
    const title = fold(book.title), author = fold(book.author);
    if (!words.every((w) => title.includes(w) || author.includes(w))) continue;
    const main = title.split(/[:;]/)[0].trim();
    const score = main === q || title === q ? 0 : author === q ? 1 : title.startsWith(q) ? 2
      : words.every((w) => title.includes(w)) ? 3 : 4;
    found.push({ book, score });
  }
  // The oldest entries are mostly the well-known works, so they come first.
  return found.sort((a, b) => a.score - b.score || a.book.id - b.book.id).slice(0, limit).map((f) => f.book);
}
