import type { BookContent, BookMeta } from '../core/model';
import type { FreeBook } from '../core/catalog';
import type { NewBook } from '../core/import';
import type { Note } from '../core/notes';
import type { Settings } from '../core/settings';
import type { Reading } from '../core/stats';

/**
 * Everything the app needs from the machine it runs on. The desktop build
 * implements it with files; a phone build or a synced account adds another.
 */
export interface Store {
  list(): Promise<BookMeta[]>;
  add(book: NewBook): Promise<void>;
  content(id: string): Promise<BookContent>;
  original(id: string): Promise<Uint8Array>;
  asset(id: string, name: string): Promise<Uint8Array>;
  update(id: string, patch: Partial<BookMeta>): Promise<void>;
  remove(id: string): Promise<void>;
  notes(id: string): Promise<Note[]>;
  saveNotes(id: string, notes: Note[]): Promise<void>;
  /** What was read on each day. */
  reading(): Promise<Reading>;
  addReading(day: string, words: number, ms: number): Promise<void>;
  loadSettings(): Promise<Partial<Settings>>;
  saveSettings(settings: Settings): Promise<void>;
}

/** Things only the desktop window can do. */
export interface Desktop {
  /** Matches the window frame to the theme. */
  frame(dark: boolean, background: string): void;
  autoUpdate(on: boolean): void;
  /** Calls back with the version once an update is downloaded. */
  onUpdate(ready: (version: string) => void): () => void;
  installUpdate(): void;
  /** Gets Project Gutenberg's list ready and returns its length. */
  freeBooks(): Promise<number>;
  findFree(query: string): Promise<FreeBook[]>;
  /** The EPUB of a free book. */
  getFree(id: number): Promise<Uint8Array>;
  /** Starts watching the folder picked before, if any, and returns its path. */
  watchFolder(found: (name: string, data: Uint8Array) => void): Promise<string | null>;
  chooseFolder(): Promise<string | null>;
  clearFolder(): Promise<void>;
}

declare global {
  interface Window { store: Store; desktop: Desktop }
}
export const store: Store = window.store;
export const desktop: Desktop = window.desktop;
