import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { WatchedFolder } from '../electron/folder';
import { Gutenberg } from '../electron/gutenberg';
import { Catalog, authorName, parseCsv, readCatalog } from '../src/core/catalog';

const CSV = `Text#,Type,Issued,Title,Language,Authors,Subjects,LoCC,Bookshelves\r
42,Text,1998,"Emma's ""Guide"", revised",en,"Doe, John, 1800-1870",x,P,\r
158,Text,1994-08-01,Emma,en,"Austen, Jane, 1775-1817",x,P,y\r
768,Text,1996,Wuthering Heights,en,"Brontë, Emily, 1818-1848",x,P,\r
900,Sound,1996,Emma,en,"Austen, Jane, 1775-1817",x,P,\r
1342,Text,1998-06-01,"Pride and Prejudice\nA Novel",en,"Austen, Jane, 1775-1817; Brock, C. E. (Charles Edmund), 1870-1938 [Illustrator]",x,P,\r
`;
const dir = () => mkdtemp(path.join(tmpdir(), 'inkdash-'));

it('reads the catalogue', () => {
  expect(parseCsv('a,"b ""c""\nd",\ne')).toEqual([['a', 'b "c"\nd', ''], ['e']]);
  const books = readCatalog(CSV);
  expect(books.map((b) => b.id)).toEqual([42, 158, 768, 1342]);
  expect(books[3]).toEqual({ id: 1342, title: 'Pride and Prejudice: A Novel', author: 'Jane Austen', lang: 'en' });
  expect(authorName('Tolstoy, Leo, graf, 1828-1910')).toBe('Leo Tolstoy, graf');
  expect(authorName('Homer, 751? BCE-651? BCE')).toBe('Homer');
});
it('finds books by title and author, the exact title first', () => {
  const c = new Catalog(readCatalog(CSV));
  expect(c.search('emma').map((b) => b.id)).toEqual([158, 42]);
  expect(c.search('bronte')[0].id).toBe(768);
  expect(c.search('austen pride')[0].id).toBe(1342);
  expect(c.search('  ')).toEqual([]);
  expect(c.shelves().flatMap((x) => x.books.map((b) => b.id)).sort()).toEqual([1342, 768]);
  const dunes = new Catalog([{ id: 1, title: 'Chronicle of Aescendune', author: 'A', lang: 'en' }, { id: 2, title: 'Janet of the Dunes', author: 'B', lang: 'en' }, { id: 3, title: 'The Dune Country', author: 'C', lang: 'en' }]);
  expect(dunes.search('dune').map((b) => b.id)).toEqual([3, 2, 1]);
});
it('fetches the list once, keeps an old one when offline, and only takes EPUBs', async () => {
  const file = path.join(await dir(), 'g', 'c.gz');
  const get = vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    if (u.endsWith('.csv.gz')) return new Response(gzipSync(CSV));
    if (u.endsWith('/158.epub3.images')) return new Response('', { status: 404 });
    if (u.endsWith('/158.epub.noimages')) return new Response('PK..');
    return new Response('<html>');
  });
  const g = new Gutenberg(file, 'test', get as typeof fetch);
  expect(await g.prepare()).toBe(4);
  await g.search('emma');
  expect(get).toHaveBeenCalledTimes(1);
  expect((await g.book(158)).length).toBe(4);
  await expect(g.book(42)).rejects.toThrow();
  await expect(g.book(-1)).rejects.toThrow();
  const jpeg = vi.fn(async (u: string | URL | Request) => (String(u).includes('/7/') ? new Response('', { status: 404 }) : new Response(new Uint8Array([0xff, 0xd8, 1]))));
  expect((await new Gutenberg(file, 'test', jpeg as typeof fetch).cover(5))?.length).toBe(3);
  const again = new Gutenberg(file, 'test', jpeg as typeof fetch);
  expect((await again.cover(5))?.length).toBe(3);
  expect(await again.cover(7)).toBe(null);
  await again.cover(7);
  expect(jpeg).toHaveBeenCalledTimes(2);
  const offline = vi.fn(async () => { throw new Error('offline'); });
  const { utimes } = await import('node:fs/promises');
  await utimes(file, 1, 1);
  expect(await new Gutenberg(file, 'test', offline as typeof fetch).prepare()).toBe(4);
  expect(offline).toHaveBeenCalledTimes(1);
  await expect(new Gutenberg(`${file}x`, 'test', offline as typeof fetch).prepare()).rejects.toThrow();
});
it('hands over new books once, after they are fully written', async () => {
  const d = await dir(), state = path.join(await dir(), 'f.json');
  await writeFile(path.join(d, 'old.pdf'), 'old');
  const got: string[] = [];
  const f = new WatchedFolder(state, (name) => got.push(name));
  await f.choose(d);
  f.stop();
  const look = async () => { await vi.waitFor(async () => { await f.scan(); }); f.stop(); };
  await writeFile(path.join(d, 'new.txt'), 'half');
  await writeFile(path.join(d, 'empty.epub'), '');
  await writeFile(path.join(d, 'x.epub.crdownload'), 'part');
  await look();
  await writeFile(path.join(d, 'new.txt'), 'half and the rest');
  await look();
  expect(got).toEqual([]);
  await look(); await look();
  expect(got).toEqual(['new.txt']);
  expect(JSON.parse(await readFile(state, 'utf8')).seen.length).toBe(2);
  const again = new WatchedFolder(state, (name) => got.push(name));
  await again.start(); again.stop();
  await again.scan(); await again.scan(); again.stop();
  expect(got).toEqual(['new.txt']);
  await again.clear();
  expect(again.path).toBe(null);
});
