import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FileStore } from '../electron/store';
import type { NewBook } from '../src/core/import';

let dir: string, store: FileStore;
const id = 'a'.repeat(64);
const book: NewBook = {
  meta: { id, title: 'T', author: '', format: 'txt', words: 1, addedAt: 1, updatedAt: 1, position: 0 },
  content: { sections: [], toc: [], words: 1 }, original: new Uint8Array([1]), assets: [{ name: 'i0.png', data: new Uint8Array([2]) }],
};
beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'ink-')); store = new FileStore(dir); });
afterEach(() => rm(dir, { recursive: true }));

it('stores, updates and removes a book', async () => {
  await store.add(book);
  await Promise.all([store.update(id, { position: 5 }), store.update(id, { title: 'New' })]);
  const [b] = await store.list();
  expect(b).toMatchObject({ position: 5, title: 'New' });
  expect(b.updatedAt).toBeGreaterThan(1);
  expect([...(await store.original(id))]).toEqual([1]);
  await store.remove(id);
  expect(await readdir(path.join(dir, 'books'))).toEqual([]);
});
it('rejects ids and names that are not its own', async () => {
  await expect(store.content('../../etc')).rejects.toThrow();
  await store.add(book);
  await expect(store.asset(id, '../meta.json')).rejects.toThrow();
  await expect(store.add({ ...book, assets: [{ name: '../x.png', data: new Uint8Array() }] })).rejects.toThrow();
});
it('adds up reading and keeps notes with their book', async () => {
  await store.add(book);
  await Promise.all([store.addReading('2027-01-01', 10, 500), store.addReading('2027-01-01', 5, 250)]);
  expect(await store.reading()).toEqual({ '2027-01-01': { words: 15, ms: 750 } });
  await expect(store.addReading('x', 1, 1)).rejects.toThrow();
  const note = { id: 'n', kind: 'bookmark' as const, from: 0, to: 1, text: 't', chapter: '', createdAt: 1 };
  await store.saveNotes(id, [note]);
  expect(await store.notes(id)).toEqual([note]);
  await store.remove(id);
  expect(await store.notes(id)).toEqual([]);
});
