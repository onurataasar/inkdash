import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import type { Finder, Match } from '../core/find';
import { Icon } from './Icon';

/** Search in the book. Enter opens the first match. */
export function FindPanel({ finder, query, setQuery, page, open, matched }: {
  finder: Finder; query: string; setQuery(q: string): void; page(word: number): string; open(m: Match): void; matched(words: number[]): void;
}) {
  const q = useDeferredValue(query);
  const { matches, more } = useMemo(() => finder.find(q), [finder, q]);
  useEffect(() => matched(matches.map((m) => m.word)), [matches]);
  const list = useRef<HTMLUListElement>(null);
  return (
    <aside className="panel finder" aria-label="Search in this book">
      <label className="search"><Icon name="search" size={18} />
        <input type="search" autoFocus onFocus={(e) => e.target.select()} placeholder="Search in this book" aria-label="Search in this book" value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0]) open(matches[0]);
            if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.querySelector('button')?.focus(); }
          }} />
      </label>
      <p className="hint" aria-live="polite">{q.trim().length < 2 ? 'Type at least two letters.' : more ? `First ${matches.length} matches` : matches.length === 1 ? '1 match' : `${matches.length || 'No'} matches`}</p>
      <ul ref={list} onKeyDown={(e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        e.stopPropagation();
        const li = (e.target as Element).closest('li')!;
        (e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.querySelector('button')?.focus();
      }}>
        {matches.map((m) => <li key={`${m.word}-${m.from}`}><button onClick={() => open(m)}>
          <span>{m.before}<strong>{m.text}</strong>{m.after}</span><small>{page(m.word)}</small>
        </button></li>)}
      </ul>
    </aside>
  );
}
