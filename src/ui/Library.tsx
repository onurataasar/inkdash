import { useEffect, useMemo, useRef, useState } from 'react';
import type { BookMeta } from '../core/model';
import { formatMinutes, splitAtFocus } from '../core/rsvp';
import type { Settings } from '../core/settings';
import { store } from '../platform';
import type { ImportJob, Mode, SetSettings } from './App';
import { Icon } from './Icon';

interface Props {
  books: BookMeta[]; settings: Settings; change: SetSettings; jobs: ImportJob[];
  addFiles(files: File[]): void; dismiss(key: number): void; open(id: string, mode: Mode): void;
  update(id: string, patch: Partial<BookMeta>): void; remove(id: string): Promise<void>;
}

export function progressOf(b: BookMeta): number {
  if (b.finished) return 1;
  if (!b.words) return b.pages ? (b.page ?? 0) / b.pages : 0;
  return Math.min(b.position / b.words, 0.99);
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
  const word = book.title.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
  const [a, b, c] = splitAtFocus([word]);
  const at = book.title.indexOf(word);
  return (
    <div className="cover made" data-tone={parseInt(book.id.slice(0, 2), 16) % 5}>
      <p lang={book.lang}>{book.title.slice(0, at)}{a}<b>{b}</b>{c}{book.title.slice(at + word.length)}</p>
      <small>{book.author}</small>
    </div>
  );
}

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
      <p>Your place in the book is removed too. The file you added it from stays where it is.</p>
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
  const input = useRef<HTMLInputElement>(null);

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
    const q = query.trim().toLocaleLowerCase();
    const list = books.filter((b) => !q || `${b.title} ${b.author}`.toLocaleLowerCase().includes(q));
    const by: Record<Settings['sort'], (a: BookMeta, b: BookMeta) => number> = {
      recent: (a, b) => Math.max(b.openedAt ?? 0, b.addedAt) - Math.max(a.openedAt ?? 0, a.addedAt),
      added: (a, b) => b.addedAt - a.addedAt,
      title: (a, b) => a.title.localeCompare(b.title),
      author: (a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title),
    };
    return list.sort(by[settings.sort]);
  }, [books, query, settings.sort]);

  const current = useMemo(() => books.filter((b) => b.openedAt && !b.finished).sort((a, b) => b.openedAt! - a.openedAt!)[0], [books]);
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
        <h1 className="logo" aria-label="Inkdash">In<b>k</b>dash</h1>
        {books.length > 0 && <>
          <label className="search"><Icon name="search" size={18} />
            <input type="search" placeholder="Search title or author" aria-label="Search title or author" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label="Sort books" value={settings.sort} onChange={(e) => p.change({ sort: e.target.value as Settings['sort'] })}>
            <option value="recent">Last read</option><option value="added">Date added</option>
            <option value="title">Title</option><option value="author">Author</option>
          </select>
          <button className="btn primary" onClick={pick}><Icon name="plus" size={18} />Add books</button>
        </>}
      </header>

      {jobs.length > 0 && <ul className="jobs" aria-live="polite">
        {jobs.map((j) => (
          <li key={j.key} data-state={j.state}>
            <strong>{j.name}</strong>
            <span>{j.note ?? (j.state === 'reading' ? 'Adding…' : 'Waiting')}</span>
            {j.state === 'failed' && <button className="icon" aria-label={`Dismiss ${j.name}`} onClick={() => p.dismiss(j.key)}><Icon name="close" size={16} /></button>}
          </li>
        ))}
      </ul>}

      {books.length === 0 ? (
        <main className="empty">
          <Flash words={DEMO} />
          <p>Add a book to start reading. Drop EPUB, PDF or TXT files here, or pick them from your computer.</p>
          <button className="btn primary big" onClick={pick}><Icon name="plus" size={18} />Add books</button>
        </main>
      ) : (
        <main>
          {current && !query && (
            <section className="current" aria-label="Continue reading">
              <button className="bare" tabIndex={-1} aria-hidden="true" onClick={() => p.open(current.id, modeOf(current))}><Cover book={current} /></button>
              <div>
                <h2 lang={current.lang}>{current.title}</h2>
                {current.author && <p className="by">{current.author}</p>}
                <p className="stat">
                  {percent(current)} read
                  {current.words > 0 && `, ${formatMinutes((current.words - current.position) / settings.wpm)} left at ${settings.wpm} words a minute`}
                </p>
                <div className="row">
                  {current.words > 0 && <button className="btn primary big" onClick={() => p.open(current.id, 'fast')}><Icon name="play" size={18} />Fast read</button>}
                  <button className="btn big" onClick={() => p.open(current.id, 'page')}>Read pages</button>
                </div>
              </div>
            </section>
          )}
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
                  <span>{b.author || b.format.toUpperCase()}</span>
                  <button className="icon dots" aria-label={`Options for ${b.title}`} aria-expanded={menu === b.id} onClick={() => setMenu(menu === b.id ? null : b.id)}><Icon name="more" size={18} /></button>
                </div>
                {menu === b.id && (
                  <div className="menu">
                    {b.words > 0 && <button onClick={() => p.open(b.id, 'fast')}>Fast read</button>}
                    <button onClick={() => p.open(b.id, 'page')}>Read pages</button>
                    <button onClick={() => { setMenu(null); setEditing(b); }}>Edit details</button>
                    {progressOf(b) > 0 && <button onClick={() => { setMenu(null); p.update(b.id, { position: 0, page: 0, finished: false }); }}>Start over</button>}
                    <button className="red" onClick={() => { setMenu(null); setRemoving(b); }}>Remove</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </main>
      )}
      {drag > 0 && <div className="dropping"><p>Drop to add to your library</p></div>}
      {editing && <Details book={editing} done={(patch) => { if (patch) p.update(editing.id, patch); setEditing(null); }} />}
      {removing && <Confirm book={removing} done={(yes) => { if (yes) void p.remove(removing.id); setRemoving(null); }} />}
    </div>
  );
}
