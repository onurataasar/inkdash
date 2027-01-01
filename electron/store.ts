import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { BookContent, BookMeta } from '../src/core/model';
import type { Note } from '../src/core/notes';
import type { Reading } from '../src/core/stats';
import type { NewBook } from '../src/core/import';

const ID = /^[a-f0-9]{64}$/;
const ASSET = /^(?:cover\.jpg|i\d+\.[a-z]{3,4})$/;
/** Fields the app may change on a stored book. */
const EDITABLE = ['title', 'author', 'position', 'page', 'openedAt', 'finished', 'chapter', 'contents'] as const;

async function writeAtomic(file: string, data: string) {
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

/** One folder per book below `root`; nothing else holds library state. */
export class FileStore {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private root: string) {}

  /** Runs writes one after another. */
  private write<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.catch(() => undefined);
    return run;
  }
  idle() { return this.queue; }

  private dir(id: string) {
    if (typeof id !== 'string' || !ID.test(id)) throw new Error('Bad book id');
    return path.join(this.root, 'books', id);
  }

  async list(): Promise<BookMeta[]> {
    const names = await fs.readdir(path.join(this.root, 'books')).catch(() => [] as string[]);
    const books = await Promise.all(names.filter((n) => ID.test(n)).map(async (n) => {
      try { return JSON.parse(await fs.readFile(path.join(this.dir(n), 'meta.json'), 'utf8')) as BookMeta; } catch { return null; }
    }));
    return books.filter((b) => b !== null);
  }

  add(book: NewBook) {
    return this.write(async () => {
      const dir = this.dir(book.meta.id);
      if (!['epub', 'pdf', 'txt'].includes(book.meta.format)) throw new Error('Bad format');
      // Build the folder aside and rename it, so a failed import leaves no half book.
      const tmp = `${dir}.new`;
      await fs.rm(tmp, { recursive: true, force: true });
      await fs.mkdir(tmp, { recursive: true });
      await fs.writeFile(path.join(tmp, `original.${book.meta.format}`), book.original);
      await fs.writeFile(path.join(tmp, 'content.json'), JSON.stringify(book.content));
      if (book.cover) await fs.writeFile(path.join(tmp, 'cover.jpg'), book.cover);
      for (const a of book.assets) {
        if (!ASSET.test(a.name)) throw new Error('Bad asset name');
        await fs.writeFile(path.join(tmp, a.name), a.data);
      }
      await fs.writeFile(path.join(tmp, 'meta.json'), JSON.stringify(book.meta));
      await fs.rm(dir, { recursive: true, force: true });
      await fs.rename(tmp, dir);
    });
  }

  async content(id: string): Promise<BookContent> {
    return JSON.parse(await fs.readFile(path.join(this.dir(id), 'content.json'), 'utf8'));
  }
  saveContent(id: string, content: BookContent) {
    const file = path.join(this.dir(id), 'content.json');
    return this.write(() => writeAtomic(file, JSON.stringify(content)));
  }
  async original(id: string): Promise<Uint8Array> {
    const dir = this.dir(id);
    const name = (await fs.readdir(dir)).find((n) => n.startsWith('original.'));
    if (!name) throw new Error('The book file is missing');
    return fs.readFile(path.join(dir, name));
  }
  async asset(id: string, name: string): Promise<Uint8Array> {
    if (!ASSET.test(name)) throw new Error('Bad asset name');
    return fs.readFile(path.join(this.dir(id), name));
  }

  update(id: string, patch: Partial<BookMeta>) {
    const file = path.join(this.dir(id), 'meta.json');
    return this.write(async () => {
      const meta = JSON.parse(await fs.readFile(file, 'utf8'));
      for (const k of EDITABLE) if (patch[k] !== undefined) meta[k] = patch[k];
      meta.updatedAt = Date.now();
      await writeAtomic(file, JSON.stringify(meta));
    });
  }
  remove(id: string) {
    const dir = this.dir(id);
    return this.write(() => fs.rm(dir, { recursive: true, force: true }));
  }

  async notes(id: string): Promise<Note[]> {
    try { return JSON.parse(await fs.readFile(path.join(this.dir(id), 'notes.json'), 'utf8')); } catch { return []; }
  }
  saveNotes(id: string, notes: Note[]) {
    const file = path.join(this.dir(id), 'notes.json');
    return this.write(() => writeAtomic(file, JSON.stringify(notes)));
  }

  async reading(): Promise<Reading> {
    try { return JSON.parse(await fs.readFile(path.join(this.root, 'reading.json'), 'utf8')); } catch { return {}; }
  }
  addReading(day: string, words: number, ms: number) {
    return this.write(async () => {
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || !(words >= 0) || !(ms >= 0)) throw new Error('Bad reading entry');
      const all = await this.reading();
      const d = all[day] ?? { words: 0, ms: 0 };
      all[day] = { words: d.words + Math.round(words), ms: d.ms + Math.round(ms) };
      await writeAtomic(path.join(this.root, 'reading.json'), JSON.stringify(all));
    });
  }

  async loadSettings(): Promise<object> {
    try { return JSON.parse(await fs.readFile(path.join(this.root, 'settings.json'), 'utf8')); } catch { return {}; }
  }
  saveSettings(settings: object) {
    return this.write(async () => {
      await fs.mkdir(this.root, { recursive: true });
      await writeAtomic(path.join(this.root, 'settings.json'), JSON.stringify(settings, null, 2));
    });
  }
}
