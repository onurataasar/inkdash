import { useEffect, useState } from 'react';
import type { FreeBook } from '../core/catalog';
import { desktop } from '../platform';
import { Icon } from './Icon';

const names = new Intl.DisplayNames('en', { type: 'language' });
const language = (code: string) => { try { return names.of(code) ?? code; } catch { return code; } };

/** Searches Project Gutenberg and adds a book with one click. */
export function FreeBooks({ addFiles }: { addFiles(files: File[]): void }) {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<FreeBook[] | null>(null);
  const [state, setState] = useState<Record<number, 'busy' | 'added' | 'failed'>>({});

  const prepare = () => { setFailed(false); desktop.freeBooks().then(setCount, () => setFailed(true)); };
  useEffect(prepare, []);
  useEffect(() => {
    if (!count || !query.trim()) { setFound(null); return; }
    let stale = false;
    const t = setTimeout(() => void desktop.findFree(query).then((list) => { if (!stale) setFound(list); }), 200);
    return () => { stale = true; clearTimeout(t); };
  }, [count, query]);

  const add = async (b: FreeBook) => {
    setState((s) => ({ ...s, [b.id]: 'busy' }));
    try {
      const data = await desktop.getFree(b.id);
      addFiles([new File([data as BlobPart], `${b.title}.epub`)]);
      setState((s) => ({ ...s, [b.id]: 'added' }));
    } catch { setState((s) => ({ ...s, [b.id]: 'failed' })); }
  };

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
      {found && found.length > 0 && <ul>
        {found.map((b) => (
          <li key={b.id}>
            <span><strong lang={b.lang}>{b.title}</strong><small>{[b.author, b.lang !== 'en' && language(b.lang)].filter(Boolean).join(', ')}</small></span>
            {state[b.id] === 'failed' && <em role="alert">Download failed</em>}
            <button className="btn" disabled={state[b.id] === 'busy' || state[b.id] === 'added'} aria-label={`Add ${b.title}`} onClick={() => void add(b)}>
              {state[b.id] === 'busy' ? 'Getting it…' : state[b.id] === 'added' ? 'Added' : state[b.id] === 'failed' ? 'Try again' : 'Add'}
            </button>
          </li>
        ))}
      </ul>}
    </main>
  );
}
