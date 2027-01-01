import { promises as fs, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';

const BOOK = /\.(epub|pdf|txt)$/i;
const MAX = 300 * 1024 * 1024;
interface State { path: string; seen: string[] }

/**
 * Watches one folder the reader picked and hands over books that are saved
 * there later. What was in it at the start is left alone, and a file is handed
 * over once, so a book that was removed from the library stays away.
 */
export class WatchedFolder {
  private state: State | null = null;
  private watcher?: FSWatcher;
  private timer?: ReturnType<typeof setInterval>;
  private soon?: ReturnType<typeof setTimeout>;
  private sizes = new Map<string, number>();
  private busy = false;
  constructor(private file: string, private found: (name: string, data: Uint8Array) => void) {}

  get path() { return this.state?.path ?? null; }

  async start() {
    if (!this.state) {
      try { this.state = JSON.parse(await fs.readFile(this.file, 'utf8')); } catch { return; }
    }
    this.stop();
    this.timer = setInterval(() => void this.scan(), 60_000);
    try {
      this.watcher = watch(this.state!.path, () => this.later());
      this.watcher.on('error', () => this.watcher?.close()); // The timer goes on.
    } catch { /* The folder is gone or on a drive that is not there now. */ }
    void this.scan();
  }
  stop() {
    this.watcher?.close();
    this.watcher = undefined;
    clearInterval(this.timer);
    clearTimeout(this.soon);
  }
  async choose(dir: string) {
    this.state = { path: dir, seen: (await this.files(dir)).map((f) => f.key) };
    await this.save();
    await this.start();
  }
  async clear() {
    this.stop();
    this.state = null;
    await fs.rm(this.file, { force: true });
  }

  private later() { clearTimeout(this.soon); this.soon = setTimeout(() => void this.scan(), 1000); }
  private save() { return fs.writeFile(this.file, JSON.stringify(this.state)); }
  private async files(dir: string) {
    const names = (await fs.readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && BOOK.test(e.name) && !/^[.~]/.test(e.name));
    const all = await Promise.all(names.map(async ({ name }) => {
      const s = await fs.stat(path.join(dir, name)).catch(() => null);
      return s && { name, size: s.size, key: `${name}|${s.size}|${Math.round(s.mtimeMs)}` };
    }));
    return all.filter((f) => f !== null);
  }

  /** Hands over new files whose size has stopped changing. */
  async scan() {
    const state = this.state;
    if (!state || this.busy) return;
    this.busy = true;
    try {
      const files = await this.files(state.path);
      const seen = new Set(state.seen);
      for (const f of files) {
        if (seen.has(f.key) || !f.size || f.size > MAX) continue;
        if (this.sizes.get(f.name) !== f.size) { this.sizes.set(f.name, f.size); this.later(); continue; }
        const data = await fs.readFile(path.join(state.path, f.name)).catch(() => null);
        if (!data || data.length !== f.size) { this.later(); continue; }
        if (this.state !== state) return;
        this.sizes.delete(f.name);
        seen.add(f.key);
        this.found(f.name, data);
      }
      const now = files.map((f) => f.key).filter((k) => seen.has(k));
      if (this.state === state && now.join('\n') !== state.seen.join('\n')) { state.seen = now; await this.save(); }
    } catch { /* The folder cannot be read now; the next look may work. */ } finally { this.busy = false; }
  }
}
