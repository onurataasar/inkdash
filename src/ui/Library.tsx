import { useEffect, useMemo, useRef, useState } from 'react';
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
  if (b.finished) return 'Finished';
  if (!b.words) return b.pages === 1 ? '1 page' : `${b.pages} pages`;
  const time = formatMinutes((b.words - b.position) / wpm);
  if (long) return `${time[0].toUpperCase()}${time.slice(1)} left at ${wpm} words a minute.`;
  return progressOf(b) ? `${time} left` : time;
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
const DEMO = 'Your eyes stay here while the words come to you.'.split(' ');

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
    <dialog ref={ref} onClose={() => done()} aria-label="Edit book details">
      <form onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        done({ title: String(f.get('title')).trim() || book.title, author: String(f.get('author')).trim() });
      }}>
        <h2>Edit details</h2>
        <label>Title<input name="title" defaultValue={book.title} autoFocus /></label>
        <label>Author<input name="author" defaultValue={book.author} /></label>
        <div className="row end">
          <button type="button" className="btn" onClick={() => done()}>Cancel</button>
          <button className="btn primary">Save</button>
        </div>
      </form>
    </dialog>
  );
}
function Confirm({ book, done }: { book: BookMeta; done(yes: boolean): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={() => done(false)} aria-label="Remove book">
      <h2>Remove “{book.title}”?</h2>
      <p>Your place, bookmarks and saved sentences in it are removed too. The file you added it from stays where it is.</p>
      <div className="row end">
        <button className="btn" autoFocus onClick={() => done(false)}>Keep it</button>
        <button className="btn danger" onClick={() => done(true)}>Remove book</button>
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
      title: (a, b) => a.title.localeCompare(b.title),
      author: (a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title),
    };
    return list.sort(by[settings.sort]);
  }, [books, query, settings.sort]);

  const current = useMemo(() => books.filter((b) => b.openedAt && !b.finished).sort((a, b) => b.openedAt! - a.openedAt!)[0], [books]);
  const savedIn = useMemo(() => {
    return books.map((book) => ({
      book, list: (notes[book.id] ?? []).filter((n) => matches(query, n.text, book.title, book.author)),
    })).filter((x) => x.list.length).sort((a, b) => (b.book.openedAt ?? 0) - (a.book.openedAt ?? 0));
  }, [books, notes, query]);
  const pick = () => input.current?.click();
  const modeOf = (b: BookMeta): Mode => (b.words ? settings.openIn : 'page');

  return (
    <div className="library"
      onDragEnter={(e) => { e.preventDefault(); setDrag((d) => d + 1); }}
      onDragLeave={() => setDrag((d) => d - 1)} onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); setDrag(0); p.addFiles([...e.dataTransfer.files]); }}>
      <input ref={input} type="file" hidden multiple accept=".epub,.pdf,.txt" data-testid="files"
        onChange={(e) => { p.addFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <header className="libbar">
          <h1 className="logo"><Mark />inkdash</h1>
          {(books.length > 0 || view !== 'books') && <nav className="views" aria-label="Views">
            {([['books', 'Books'], ['free', 'Free books'], ['saved', 'Saved'], ['stats', 'Stats']] as const).map(([id, name]) =>
              <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>{name}</button>)}
          </nav>}
          <button className="icon" aria-label="Settings" title="Settings" aria-expanded={setup} onClick={() => setSetup(!setup)}><Icon name="sliders" /></button>
          {books.length > 0 && <>
            {(view === 'books' || view === 'saved') && <label className="search"><Icon name="search" size={18} />
              <input type="search" placeholder="Search your library" aria-label="Search your library" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>}
            <button className="btn light" onClick={pick}><Icon name="plus" size={18} />Add books</button>
          </>}
      </header>
      <div className="scroll" key={view}>
        {view === 'books' && current && !query && (
          <section className="band current" aria-label="Current book">
            <Cover book={current} />
            <div>
              <h2 lang={current.lang}>{current.title}</h2>
              <p>{[current.chapter && chapterName(current.chapter, current.lang).replace(/[.\s]+$/, ''), timeLeft(current, settings.wpm, true)].filter(Boolean).join('. ')}</p>
              <span className="bar"><i style={{ width: percent(current) }} /></span>
              <div className="row">
                {current.words > 0 && <button className="btn primary big" onClick={() => p.open(current.id, 'fast')}><Icon name="play" size={22} />Keep reading fast</button>}
                <button className="btn dark big" onClick={() => p.open(current.id, 'page')}>Open as pages</button>
              </div>
            </div>
          </section>
        )}

      {jobs.length > 0 && <ul className="jobs" aria-live="polite">
        {jobs.map((j) => (
          <li key={j.key} data-state={j.state}>
            <strong>{j.name}</strong>
            <span>{j.note ?? (j.state === 'reading' ? 'Adding…' : 'Waiting')}</span>
            {j.state === 'failed' && <button className="icon" aria-label={`Dismiss ${j.name}`} onClick={() => p.dismiss(j.key)}><Icon name="close" size={16} /></button>}
          </li>
        ))}
      </ul>}

      {view === 'free' ? <FreeBooks add={(file) => { p.addFiles([file]); setQuery(''); setView((v) => (v === 'free' ? 'books' : v)); }} /> : books.length === 0 ? (
        <main className="empty">
          <Flash words={DEMO} />
          <p>Add a book to start reading. Drop EPUB, PDF or TXT files here, or pick them from your computer.</p>
          <div className="row">
            <button className="btn primary big" onClick={pick}><Icon name="plus" size={18} />Add books</button>
            <button className="btn big" onClick={() => setView('free')}>Find free books</button>
          </div>
        </main>
      ) : view === 'stats' ? (
        <main><div className="libhead"><h2>Your reading</h2></div><Stats finished={books.filter((b) => b.finished).length + settings.finishedRemoved} /></main>
      ) : view === 'saved' ? (
        <main className="saved">
          {savedIn.length === 0 && <p className="none">{query ? `Nothing saved matches “${query}”.` : 'While you read, press S to save the sentence or B to bookmark your place. They show up here.'}</p>}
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
            <h2>Your library</h2>
            <Select label="Sort books" value={settings.sort} set={(sort) => p.change({ sort: sort as Settings['sort'] })}
              options={[{ value: 'recent', label: 'Last read' }, { value: 'added', label: 'Date added' }, { value: 'title', label: 'Title' }, { value: 'author', label: 'Author' }]} />
          </div>
          {shown.length === 0 && <p className="none">No book matches “{query}”.</p>}
          <ul className="grid">
            {shown.map((b) => (
              <li key={b.id}>
                <button className="bare" onClick={() => p.open(b.id, modeOf(b))} aria-label={`Open ${b.title}`}>
                  <Cover book={b} />
                  <span className="bar"><i style={{ width: percent(b) }} /></span>
                  <strong lang={b.lang}>{b.title}</strong>
                </button>
                <div className="sub">
                  <span>{timeLeft(b, settings.wpm)}</span>
                  <button className="icon dots" aria-label={`Options for ${b.title}`} aria-expanded={menu === b.id} onClick={() => setMenu(menu === b.id ? null : b.id)}><Icon name="more" size={18} /></button>
                </div>
                {menu === b.id && (
                  <div className="menu">
                    {b.words > 0 && <button onClick={() => p.open(b.id, 'fast')}>Read fast</button>}
                    <button onClick={() => p.open(b.id, 'page')}>Open as pages</button>
                    <button onClick={() => { setMenu(null); setEditing(b); }}>Edit details</button>
                    {progressOf(b) > 0 && <button onClick={() => { setMenu(null); p.update(b.id, { position: b.start ?? 0, page: 0, finished: false }); }}>Start over</button>}
                    <button className="red" onClick={() => { setMenu(null); setRemoving(b); }}>Remove</button>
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
      {drag > 0 && <div className="dropping"><p>Drop to add to your library</p></div>}
      {editing && <Details book={editing} done={(patch) => { if (patch) p.update(editing.id, patch); setEditing(null); }} />}
      {removing && <Confirm book={removing} done={(yes) => { if (yes) void p.remove(removing.id); setRemoving(null); }} />}
    </div>
  );
}
