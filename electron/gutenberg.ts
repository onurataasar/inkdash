import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { readCatalog, searchCatalog, type FreeBook } from '../src/core/catalog';

const SITE = 'https://www.gutenberg.org';
const WEEK = 7 * 24 * 3600_000;
const MAX_BOOK = 300 * 1024 * 1024;

/**
 * Project Gutenberg, used the way its rules ask: the catalogue they publish for
 * programs is fetched at most once a week and searched on this computer, and a
 * book is fetched only when the reader asks for it.
 * https://www.gutenberg.org/policy/robot_access
 */
export class Gutenberg {
  private books?: Promise<FreeBook[]>;
  constructor(private file: string, private agent: string, private get: typeof fetch = fetch, private site = SITE) {}

  private async fetch(url: string): Promise<Response> {
    return this.get(this.site + url, { headers: { 'User-Agent': this.agent }, signal: AbortSignal.timeout(120_000) });
  }

  private async load(): Promise<FreeBook[]> {
    const read = async () => readCatalog((await promisify(gunzip)(await fs.readFile(this.file))).toString('utf8'));
    const age = await fs.stat(this.file).then((s) => Date.now() - s.mtimeMs, () => Infinity);
    if (age < WEEK) {
      try { return await read(); } catch { /* Damaged: fetch it again. */ }
    }
    try {
      const res = await this.fetch('/cache/epub/feeds/pg_catalog.csv.gz');
      if (!res.ok) throw new Error(`Catalogue: ${res.status}`);
      const raw = Buffer.from(await res.arrayBuffer());
      // The client may have unpacked it already.
      const csv = raw[0] === 0x1f && raw[1] === 0x8b ? await promisify(gunzip)(raw) : raw;
      const books = readCatalog(csv.toString('utf8'));
      const { gzipSync } = await import('node:zlib');
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      await fs.writeFile(`${this.file}.tmp`, csv === raw ? gzipSync(raw) : raw);
      await fs.rename(`${this.file}.tmp`, this.file);
      return books;
    } catch (e) {
      if (age === Infinity) throw e;
      return read(); // An old list is better than none.
    }
  }

  /** Gets the list ready and says how many books it has. */
  async prepare(): Promise<number> {
    this.books ??= this.load();
    try { return (await this.books).length; } catch (e) { this.books = undefined; throw e; }
  }
  async search(query: string): Promise<FreeBook[]> {
    await this.prepare();
    return searchCatalog(await this.books!, String(query).slice(0, 200));
  }
  async book(id: number): Promise<Uint8Array> {
    if (!Number.isInteger(id) || id <= 0) throw new Error('Bad book number');
    for (const kind of ['epub3.images', 'epub.noimages']) {
      const res = await this.fetch(`/ebooks/${id}.${kind}`);
      if (res.status === 404) continue;
      if (!res.ok || Number(res.headers.get('content-length')) > MAX_BOOK) throw new Error(`Book ${id}: ${res.status}`);
      const data = new Uint8Array(await res.arrayBuffer());
      if (data[0] === 0x50 && data[1] === 0x4b) return data;
    }
    throw new Error(`Book ${id} has no EPUB`);
  }
}
