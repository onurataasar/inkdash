import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BookMeta } from '../core/model';
import { bookId, readBook } from '../core/import';
import { ImportError } from '../core/model';
import { withDefaults, type Settings } from '../core/settings';
import { padName } from '../core/pad';
import { startPads, usePad } from './pad';
import { desktop, store } from '../platform';
import { Library } from './Library';
import { Reader } from './Reader';
import { setLanguage, t } from '../text';

export type Mode = 'fast' | 'page';
export type SetSettings = (patch: Partial<Settings>) => void;
export interface ImportJob { key: number; name: string; state: 'waiting' | 'reading' | 'failed'; note?: string }

let jobKey = 0;

export function App() {
  const [books, setBooks] = useState<BookMeta[] | null>(null);
  const [settings, setAll] = useState<Settings | null>(null);
  const [open, setOpen] = useState<{ id: string; mode: Mode; word?: number } | null>(null);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [notice, setNotice] = useState('');
  const [updateReady, setUpdateReady] = useState('');
  const [folder, setFolder] = useState<string | null>(null);
  const known = useRef<BookMeta[]>([]);
  const chain = useRef(Promise.resolve());
  if (books) known.current = books;

  useEffect(() => {
    void store.list().then(setBooks);
    void store.loadSettings().then((s) => setAll(withDefaults(s)));
  }, []);

  // Everything below is drawn again when the settings change, in the language set here.
  if (settings) setLanguage(settings.language);
  const language = settings && t.code;
  useLayoutEffect(() => { if (language) document.documentElement.lang = language; }, [language]);
  const theme = settings?.theme, reading = !!open;
  useLayoutEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    const css = getComputedStyle(document.documentElement);
    const colour = (name: string) => css.getPropertyValue(name).trim();
    desktop.frame(css.colorScheme === 'dark', colour('--bg'), colour(reading ? '--bg' : '--band'), colour(reading ? '--text' : '--band-text'));
  }, [theme, reading]);
  // Room for the window buttons at the right end of the top bar. There are none in full screen.
  useLayoutEffect(() => {
    const bar = (navigator as { windowControlsOverlay?: EventTarget & { visible: boolean; getTitlebarAreaRect(): DOMRect } }).windowControlsOverlay;
    if (!bar) return;
    // While the window changes size, its width and the title bar's can be from before and after. So this looks again a little
    // later, and never leaves less room than the three buttons need: 46 points each, whatever the zoom.
    let shown = bar.visible, later = 0;
    const fit = () => {
      shown ||= bar.visible;
      const room = Math.max(138, Math.min(260, innerWidth - bar.getTitlebarAreaRect().right));
      document.documentElement.style.setProperty('--controls', `${shown && !document.fullscreenElement ? room : 0}px`);
    };
    const look = () => { fit(); clearTimeout(later); later = window.setTimeout(fit, 250); };
    look();
    bar.addEventListener('geometrychange', look);
    addEventListener('resize', look);
    document.addEventListener('fullscreenchange', look);
    return () => { clearTimeout(later); bar.removeEventListener('geometrychange', look); removeEventListener('resize', look); document.removeEventListener('fullscreenchange', look); };
  }, []);
  const auto = settings?.autoUpdate;
  useEffect(() => { if (auto !== undefined) desktop.autoUpdate(auto); }, [auto]);
  useEffect(() => desktop.onUpdate(setUpdateReady), []);

  useEffect(startPads, []);
  const pad = usePad(), padId = pad?.id;
  useEffect(() => { if (pad) setNotice(t.pad.connected(padName(pad.kind, pad.id))); }, [padId]);
  useEffect(() => {
    const unknown = () => setNotice(t.pad.unknown);
    addEventListener('pad-unknown', unknown);
    return () => removeEventListener('pad-unknown', unknown);
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (!settings) return;
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => void store.saveSettings(settings), 250);
    return () => clearTimeout(t);
  }, [settings]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const change = useCallback<SetSettings>((patch) => setAll((s) => s && { ...s, ...patch }), []);
  const update = useCallback((id: string, patch: Partial<BookMeta>) => {
    setBooks((list) => list && list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    void store.update(id, patch);
  }, []);
  const remove = useCallback(async (id: string) => {
    await store.remove(id);
    if (known.current.find((b) => b.id === id)?.finished) setAll((s) => s && { ...s, finishedRemoved: s.finishedRemoved + 1 });
    setBooks((list) => list && list.filter((b) => b.id !== id));
  }, []);

  /** Adds files one at a time; a bad file never stops the others. */
  const addFiles = useCallback((files: File[], show = false) => {
    for (const file of files) {
      const key = ++jobKey;
      const patch = (p: Partial<ImportJob>) => setJobs((j) => j.map((x) => (x.key === key ? { ...x, ...p } : x)));
      setJobs((j) => [...j, { key, name: file.name, state: 'waiting' }]);
      chain.current = chain.current.then(async () => {
        patch({ state: 'reading' });
        try {
          const data = new Uint8Array(await file.arrayBuffer());
          const id = await bookId(data);
          let same = known.current.find((b) => b.id === id);
          if (same && !show) setNotice(t.add.already(same.title));
          else if (!same) {
            const book = await readBook(id, file.name, data, (n, of) => patch({ note: t.add.page(n, of) }));
            await store.add(book);
            known.current = [...known.current, book.meta];
            setBooks((list) => [...(list ?? []), book.meta]);
            same = book.meta;
          }
          if (show && same) openBook.current(same);
          setJobs((j) => j.filter((x) => x.key !== key));
        } catch (e) {
          console.error(e);
          patch({ state: 'failed', note: e instanceof ImportError ? e.message : t.add.failed });
        }
      });
    }
  }, []);

  const openBook = useRef((_b: BookMeta) => undefined as void);
  openBook.current = (b) => {
    update(b.id, { openedAt: Date.now() });
    setOpen({ id: b.id, mode: b.words ? settings!.openIn : 'page' });
  };
  // Books opened with the app in the system, such as with a double click.
  const started = !!books && !!settings;
  useEffect(() => { if (started) desktop.onOpenFile((name, data) => addFiles([new File([data as BlobPart], name)], true)); }, [started, addFiles]);

  // Books saved in the watched folder. Wait for the library, to tell which ones are in it.
  const loaded = !!books;
  useEffect(() => {
    if (loaded) void desktop.watchFolder((name, data) => addFiles([new File([data as BlobPart], name)])).then(setFolder);
  }, [loaded, addFiles]);

  // The library takes dropped files itself. An open book sends them there.
  useEffect(() => {
    if (!reading) return;
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      const files = [...(e.dataTransfer?.files ?? [])];
      if (!files.length) return;
      addFiles(files);
      setNotice(t.add.files(files.length));
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => { removeEventListener('dragover', over); removeEventListener('drop', drop); };
  }, [reading, addFiles]);

  if (!books || !settings) return null;
  const book = open && books.find((b) => b.id === open.id);
  const next = books.filter((b) => b.id !== open?.id && !b.finished).sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0) || b.addedAt - a.addedAt)[0];
  return (
    <>
      {book ? (
        <Reader key={book.id} book={book} startMode={open.mode} startWord={open.word} notify={setNotice} settings={settings} change={change} update={update} close={() => setOpen(null)} next={next} openNext={openBook.current} />
      ) : (
        <Library books={books} settings={settings} change={change} jobs={jobs} addFiles={addFiles} folder={folder} setFolder={setFolder}
          dismiss={(key) => setJobs((j) => j.filter((x) => x.key !== key))}
          open={(id, mode, word) => { update(id, { openedAt: Date.now() }); setOpen({ id, mode, word }); }} update={update} remove={remove} />
      )}
      {updateReady && !book && (
        <div className="update" role="status">{t.update.ready(updateReady)}
          <button className="btn primary" onClick={() => desktop.installUpdate()}>{t.update.restart}</button>
        </div>
      )}
      <div className="notice" role="status" data-show={!!notice}>{notice}</div>
    </>
  );
}
