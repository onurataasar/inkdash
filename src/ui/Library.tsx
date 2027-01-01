import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BookMeta } from '../core/model';
import { formatMinutes, splitAtFocus } from '../core/rsvp';
import type { Settings } from '../core/settings';
import type { Note } from '../core/notes';
import { chapterName, matches } from '../core/text';
import { store } from '../platform';
import type { ImportJob, Mode, SetSettings } from './App';
import { FreeBooks } from './FreeBooks';
import { Icon, Mark } from './Icon';
import { NoteList } from './Saved';
import { PadHints } from './PadHints';
import { Select } from './Select';
import { SettingsPanel } from './SettingsPanel';
import { Stats } from './Stats';
import { t } from '../text';

interface Props {
  books: BookMeta[]; settings: Settings; change: SetSettings; jobs: ImportJob[];
  folder: string | null; setFolder(path: string | null): void;
  addFiles(files: File[]): void; dismiss(key: number): void; open(id: string, mode: Mode, word?: number): void;
  update(id: string, patch: Partial<BookMeta>): void; remove(id: string): Promise<void>;
}

export function progressOf(b: BookMeta): number {
  if (b.finished) return 1;
  if (!b.words) return b.pages ? (b.page ?? 0) / b.pages : 0;
  return b.position <= (b.start ?? 0) ? 0 : Math.min(b.position / b.words, 0.99);
}
function timeLeft(b: BookMeta, wpm: number, long = false): string {
  if (b.finished) return t.lib.finished;
  if (!b.words) return t.pages(b.pages ?? 0);
  const time = formatMinutes((b.words - b.position) / wpm);
  if (long) return t.timeLeftAt(time, wpm);
  return progressOf(b) ? t.timeLeft(time) : time;
}
/** A chapter that is only a number says what it is. */
function chapterLine(b: BookMeta): string {
  const name = chapterName(b.chapter!, b.lang).replace(/[.\s]+$/, '');
  return /^(?:\d+|[IVXLC]+)$/.test(name) ? t.lib.chapter(name) : name;
}
const percent = (b: BookMeta) => `${Math.floor(progressOf(b) * 100)}%`;

function Flash({ words }: { words: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setI((i + 1) % words.length), /[.]$/.test(words[i]) ? 1500 : 260);
    return () => clearTimeout(t);
  }, [i, words]);
  const [a, b, c] = splitAtFocus([words[i]]);
  return <div className="flash" aria-hidden="true"><span>{a}</span><b>{b}</b><span>{c}</span></div>;
}

export function Cover({ book }: { book: BookMeta }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!book.cover) return;
    let made: string | undefined, gone = false;
    void store.asset(book.id, book.cover).then((d) => {
      if (gone) return;
      made = URL.createObjectURL(new Blob([d as BlobPart], { type: 'image/jpeg' }));
      setUrl(made);
    }).catch(() => undefined);
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [book.id, book.cover]);
  if (book.cover) return <div className="cover">{url && <img src={url} alt="" draggable={false} />}</div>;
  return <MadeCover title={book.title} author={book.author} lang={book.lang} seed={parseInt(book.id.slice(0, 4), 16)} />;
}
/** A drawn cover for books without a picture. */
export function MadeCover({ title, author, lang, seed }: { title: string; author: string; lang?: string; seed: number }) {
  return (
    <div className="cover made" data-tone={(seed & 255) % 6}>
      <svg viewBox="0 0 200 300" aria-hidden="true">{ART[(seed >> 8) % ART.length]}</svg>
      <p lang={lang}>{title}</p>
      <small>{author}</small>
    </div>
  );
}
/** Shapes for books without a cover image. --a and --b come from the cover's tone. */
const A = { fill: 'var(--a)' }, B = { fill: 'var(--b)' };
const ART = [
  <><circle cx="130" cy="192" r="66" style={A} /><circle cx="130" cy="192" r="40" style={B} /></>,
  <><circle cx="74" cy="196" r="52" style={A} /><circle cx="126" cy="196" r="52" style={B} /></>,
  <><path d="M0 196C40 174 70 214 104 194S168 176 200 196V248C160 232 130 262 96 244S36 232 0 252Z" style={A} /><circle cx="146" cy="158" r="20" style={B} /></>,
  <><ellipse cx="100" cy="196" rx="84" ry="52" style={A} /><ellipse cx="110" cy="204" rx="56" ry="33" style={B} /></>,
  <><path d="M100 130A62 62 0 0 0 100 254Z" style={A} /><path d="M100 130A62 62 0 0 1 100 254Z" style={B} /></>,
];

function Details({ book, done }: { book: BookMeta; done(patch?: Partial<BookMeta>): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={() => done()} aria-label={t.lib.editLabel}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        done({ title: String(f.get('title')).trim() || book.title, author: String(f.get('author')).trim() });
      }}>
        <h2>{t.lib.edit}</h2>
        <label>{t.lib.title}<input name="title" defaultValue={book.title} autoFocus /></label>
        <label>{t.lib.author}<input name="author" defaultValue={book.author} /></label>
        <div className="row end">
          <button type="button" className="btn" onClick={() => done()}>{t.lib.cancel}</button>
          <button className="btn primary">{t.lib.save}</button>
        </div>
      </form>
    </dialog>
  );
}
function Confirm({ book, done }: { book: BookMeta; done(yes: boolean): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={() => done(false)} aria-label={t.lib.removeLabel}>
      <h2>{t.lib.removeAsk(book.title)}</h2>
      <p>{t.lib.removeHint}</p>
      <div className="row end">
        <button className="btn" autoFocus onClick={() => done(false)}>{t.lib.keep}</button>
        <button className="btn danger" onClick={() => done(true)}>{t.lib.removeLabel}</button>
      </div>
    </dialog>
  );
}

export function Library(p: Props) {
  const { books, settings, jobs } = p;
  const [query, setQuery] = useState('');
  const [drag, setDrag] = useState(0);
  const [menu, setMenu] = useState<string | null>(null);
  const [editing, setEditing] = useState<BookMeta | null>(null);
  const [removing, setRemoving] = useState<BookMeta | null>(null);
  const [setup, setSetup] = useState(false);
  const [view, setView] = useState<'books' | 'saved' | 'stats' | 'free'>('books');
  const [notes, setNotes] = useState<Record<string, Note[]>>({});
  useEffect(() => {
    if (view !== 'saved') return;
    void Promise.all(books.map(async (b) => [b.id, await store.notes(b.id)] as const)).then((all) => setNotes(Object.fromEntries(all)));
  }, [view, books]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!setup) return;
    const shut = (e: KeyboardEvent) => { if (e.key === 'Escape') setSetup(false); };
    addEventListener('keydown', shut);
    return () => removeEventListener('keydown', shut);
  }, [setup]);

  useEffect(() => {
    if (!menu) return;
    const shut = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e.type === 'pointerdown' && (e.target as Element).closest('.menu, .dots')) return;
      setMenu(null);
    };
    addEventListener('pointerdown', shut);
    addEventListener('keydown', shut);
    return () => { removeEventListener('pointerdown', shut); removeEventListener('keydown', shut); };
  }, [menu]);

  const shown = useMemo(() => {
    const list = books.filter((b) => matches(query, b.title, b.author));
    const by: Record<Settings['sort'], (a: BookMeta, b: BookMeta) => number> = {
      recent: (a, b) => Math.max(b.openedAt ?? 0, b.addedAt) - Math.max(a.openedAt ?? 0, a.addedAt),
      added: (a, b) => b.addedAt - a.addedAt,
      title: (a, b) => a.title.localeCompare(b.title, t.code),
      author: (a, b) => a.author.localeCompare(b.author, t.code) || a.title.localeCompare(b.title, t.code),
    };
    return list.sort(by[settings.sort]);
  }, [books, query, settings.sort]);

  const current = useMemo(() => books.filter((b) => b.openedAt && !b.finished).sort((a, b) => b.openedAt! - a.openedAt!)[0], [books]);
  const savedIn = useMemo(() => {
    return books.map((book) => ({
      book, list: (notes[book.id] ?? []).filter((n) => matches(query, n.text, book.title, book.author)),
    })).filter((x) => x.list.length).sort((a, b) => (b.book.openedAt ?? 0) - (a.book.openedAt ?? 0));
  }, [books, notes, query]);
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = bar.current!;
    const fit = () => {
      el.dataset.tight = 'false';
      const room = el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight);
      el.dataset.tight = String(el.lastElementChild!.getBoundingClientRect().right > room + 1);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    void document.fonts.ready.then(fit);
    return () => watch.disconnect();
  }, [view, books.length > 0, t.code]);
  const pick = () => input.current?.click();
  const modeOf = (b: BookMeta): Mode => (b.words ? settings.openIn : 'page');

  return (
    <div className="library"
      onDragEnter={(e) => { e.preventDefault(); setDrag((d) => d + 1); }}
      onDragLeave={() => setDrag((d) => d - 1)} onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); setDrag(0); p.addFiles([...e.dataTransfer.files]); }}>
      <input ref={input} type="file" hidden multiple accept=".epub,.pdf,.txt" data-testid="files"
        onChange={(e) => { p.addFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <header className="libbar" ref={bar}>
          <h1 className="logo"><Mark />inkdash</h1>
          {(books.length > 0 || view !== 'books') && <nav className="views" aria-label={t.lib.views}>
            {([['books', t.lib.books], ['free', t.lib.free], ['saved', t.lib.saved], ['stats', t.lib.stats]] as const).map(([id, name]) =>
              <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>{name}</button>)}
          </nav>}
          <button className="icon" data-do="settings" aria-label={t.settings} title={t.settings} aria-expanded={setup} onClick={() => setSetup(!setup)}><Icon name="sliders" /></button>
          {books.length > 0 && <>
            {(view === 'books' || view === 'saved') && <label className="search"><Icon name="search" size={18} />
              <input type="search" placeholder={t.lib.search} aria-label={t.lib.search} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>}
            <button className="btn light" aria-label={t.addBooks} title={t.addBooks} onClick={pick}><Icon name="plus" size={18} /><span>{t.addBooks}</span></button>
          </>}
      </header>
      <div className="scroll" key={view}>
        {view === 'books' && current && !query && (
          <section className="band current" aria-label={t.lib.current}>
            <Cover book={current} />
            <div>
              <h2 lang={current.lang}>{current.title}</h2>
              {current.chapter && <p lang={current.lang}>{chapterLine(current)}</p>}
              <p>{timeLeft(current, settings.wpm, true)}</p>
              <span className="bar"><i style={{ width: percent(current) }} /></span>
              <div className="row">
                {current.words > 0 && <button className="btn primary big" onClick={() => p.open(current.id, 'fast')}><Icon name="play" size={22} />{t.keepReadingFast}</button>}
                <button className="btn dark big" onClick={() => p.open(current.id, 'page')}>{t.openAsPages}</button>
              </div>
            </div>
          </section>
        )}

      {jobs.length > 0 && <ul className="jobs" aria-live="polite">
        {jobs.map((j) => (
          <li key={j.key} data-state={j.state}>
            <strong>{j.name}</strong>
            <span>{j.note ?? (j.state === 'reading' ? t.add.reading : t.add.waiting)}</span>
            {j.state === 'failed' && <button className="icon" aria-label={t.add.dismiss(j.name)} onClick={() => p.dismiss(j.key)}><Icon name="close" size={16} /></button>}
          </li>
        ))}
      </ul>}

      {view === 'free' ? <FreeBooks add={(file) => { p.addFiles([file]); setQuery(''); setView((v) => (v === 'free' ? 'books' : v)); }} /> : books.length === 0 ? (
        <main className="empty">
          <Flash key={t.code} words={t.lib.demo} />
          <p>{t.lib.empty}</p>
          <div className="row">
            <button className="btn primary big" onClick={pick}><Icon name="plus" size={18} />{t.addBooks}</button>
            <button className="btn big" onClick={() => setView('free')}>{t.lib.findFree}</button>
          </div>
        </main>
      ) : view === 'stats' ? (
        <main><div className="libhead"><h2>{t.lib.statsHeading}</h2></div><Stats finished={books.filter((b) => b.finished).length + settings.finishedRemoved} /></main>
      ) : view === 'saved' ? (
        <main className="saved">
          {savedIn.length === 0 && <p className="none">{query ? t.lib.noSavedMatch(query) : t.lib.nothingSaved}</p>}
          {savedIn.map(({ book, list }) => (
            <section key={book.id}>
              <h2 lang={book.lang}>{book.title}</h2>
              <NoteList notes={list} open={(n) => p.open(book.id, modeOf(book), n.from)} remove={(n) => {
                const left = notes[book.id].filter((x) => x.id !== n.id);
                setNotes({ ...notes, [book.id]: left });
                void store.saveNotes(book.id, left);
              }} />
            </section>
          ))}
        </main>
      ) : (
        <main>
          <div className="libhead">
            <h2>{t.lib.heading}</h2>
            <Select label={t.lib.sort} value={settings.sort} set={(sort) => p.change({ sort: sort as Settings['sort'] })}
              options={[{ value: 'recent', label: t.lib.recent }, { value: 'added', label: t.lib.added }, { value: 'title', label: t.lib.title }, { value: 'author', label: t.lib.author }]} />
          </div>
          {shown.length === 0 && <p className="none">{t.lib.noMatch(query)}</p>}
          <ul className="grid">
            {shown.map((b) => (
              <li key={b.id}>
                <button className="bare" onClick={() => p.open(b.id, modeOf(b))} aria-label={t.lib.open(b.title)}>
                  <Cover book={b} />
                  <span className="bar"><i style={{ width: percent(b) }} /></span>
                  <strong lang={b.lang}>{b.title}</strong>
                </button>
                <div className="sub">
                  <span>{timeLeft(b, settings.wpm)}</span>
                  <button className="icon dots" aria-label={t.lib.options(b.title)} aria-expanded={menu === b.id} onClick={() => setMenu(menu === b.id ? null : b.id)}><Icon name="more" size={18} /></button>
                </div>
                {menu === b.id && (
                  <div className="menu">
                    {b.words > 0 && <button onClick={() => p.open(b.id, 'fast')}>{t.readFast}</button>}
                    <button onClick={() => p.open(b.id, 'page')}>{t.openAsPages}</button>
                    <button onClick={() => { setMenu(null); setEditing(b); }}>{t.lib.edit}</button>
                    {progressOf(b) > 0 && <button onClick={() => { setMenu(null); p.update(b.id, { position: b.start ?? 0, page: 0, finished: false }); }}>{t.lib.startOver}</button>}
                    <button className="red" onClick={() => { setMenu(null); setRemoving(b); }}>{t.remove}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </main>
      )}
      </div>
      {setup && <><div className="scrim" onClick={() => setSetup(false)} /><SettingsPanel settings={settings} change={p.change} folder={p.folder} setFolder={p.setFolder} /></>}
      <PadHints place="library" />
      {drag > 0 && <div className="dropping"><p>{t.lib.drop}</p></div>}
      {editing && <Details book={editing} done={(patch) => { if (patch) p.update(editing.id, patch); setEditing(null); }} />}
      {removing && <Confirm book={removing} done={(yes) => { if (yes) void p.remove(removing.id); setRemoving(null); }} />}
    </div>
  );
}
