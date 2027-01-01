import { useEffect, useRef, useState } from 'react';
import type { FreeBook, Shelf } from '../core/catalog';
import { desktop } from '../platform';
import { Icon } from './Icon';
import { MadeCover } from './Library';

const names = new Intl.DisplayNames('en', { type: 'language' });
const language = (code: string) => { try { return names.of(code) ?? code; } catch { return code; } };

/** A cover that is only asked for when it comes into view. */
function FreeCover({ book }: { book: FreeBook }) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined, gone = false;
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      void desktop.freeCover(book.id).then((d) => {
        if (gone || !d) return;
        made = URL.createObjectURL(new Blob([d as BlobPart], { type: 'image/jpeg' }));
        setUrl(made);
      });
    }, { rootMargin: '100px' });
    o.observe(ref.current!);
    return () => { gone = true; o.disconnect(); if (made) URL.revokeObjectURL(made); };
  }, [book.id]);
  return <div ref={ref}>{url ? <div className="cover"><img src={url} alt="" draggable={false} /></div> : <MadeCover title={book.title} author={book.author} lang={book.lang} seed={book.id * 263} />}</div>;
}

/** Recommends and searches books of Project Gutenberg, and adds one with a click. */
export function FreeBooks({ add }: { add(file: File): void }) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FreeBook[] | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [state, setState] = useState<Record<number, 'busy' | 'failed'>>({});

  const prepare = () => {
    setFailed(false);
    desktop.freeBooks().then(async (n) => { setShelves(await desktop.freeShelves()); setCount(n); }, () => setFailed(true));
  };
  useEffect(prepare, []);
  useEffect(() => {
    if (!count || !query.trim()) { setFound(null); return; }
    let stale = false;
    const t = setTimeout(() => void desktop.findFree(query).then((list) => { if (!stale) setFound(list); }), 200);
    return () => { stale = true; clearTimeout(t); };
  }, [count, query]);

  const get = async (b: FreeBook) => {
    setState((s) => ({ ...s, [b.id]: 'busy' }));
    try {
      const data = await desktop.getFree(b.id);
      add(new File([data as BlobPart], `${b.title}.epub`));
      setState(({ [b.id]: _, ...rest }) => rest);
    } catch { setState((s) => ({ ...s, [b.id]: 'failed' })); }
  };
  const grid = (books: FreeBook[]) => (
    <ul className="grid">
      {books.map((b) => (
        <li key={b.id}>
          <button className="bare" aria-label={`Add ${b.title}`} disabled={state[b.id] === 'busy'} onClick={() => void get(b)}>
            <FreeCover book={b} />
            <span className="add" data-state={state[b.id]}>{state[b.id] === 'busy' ? 'Getting it…' : state[b.id] === 'failed' ? 'Failed. Try again' : <><Icon name="plus" size={16} />Add</>}</span>
          </button>
          <strong lang={b.lang} title={b.title}>{b.title}</strong>
          <small>{[b.author, b.lang !== 'en' && language(b.lang)].filter(Boolean).join(', ')}</small>
        </li>
      ))}
    </ul>
  );

  return (
    <main className="free">
      <div className="libhead"><h2>Free books</h2></div>
      <label className="search"><Icon name="search" size={20} />
        <input type="search" autoFocus placeholder="Title or author" aria-label="Search free books" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p className="hint">
        {failed ? <>The list of books could not be loaded. Check your connection. <button className="link" onClick={prepare}>Try again</button></>
          : count === null ? 'Getting the list of books from Project Gutenberg…'
            : <>{count.toLocaleString('en')} books from Project Gutenberg. They are free of copyright in the US. Elsewhere, check the rules of your country.</>}
      </p>
      {found?.length === 0 && <p className="none">No free book matches “{query.trim()}”.</p>}
      {found ? found.length > 0 && grid(found) : shelves.map((s) => <section key={s.name}><h3>{s.name}</h3>{grid(s.books)}</section>)}
    </main>
  );
}
