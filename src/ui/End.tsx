import { useLayoutEffect, useRef } from 'react';
import type { BookMeta } from '../core/model';
import { Cover } from './Library';
import { t } from '../text';

/** Shown after the last word of a book. */
export function End({ book, saved, next, open, close, stay, again }: {
  book: BookMeta; saved: number; next?: BookMeta; open(b: BookMeta): void; close(): void; stay(): void; again(): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => ref.current?.showModal(), []);
  return (
    <dialog className="end-of-book" ref={ref} onClose={stay} aria-label={t.end.label}>
      <div className="done"><Cover book={book} /><div>
        <small>{t.end.finished}</small>
        <h2 lang={book.lang}>{book.title}</h2>
        <p>{[book.author, book.words > 0 && t.words(book.words), saved > 0 && t.end.saved(saved)].filter(Boolean).join('. ')}</p>
      </div></div>
      {next && <button className="upnext" onClick={() => open(next)}><Cover book={next} /><span><small>{t.end.next}</small><strong lang={next.lang}>{next.title}</strong>{next.author}</span></button>}
      <div className="row">
        <button className="btn primary" autoFocus onClick={close}>{t.backToLibrary}</button>
        <button className="btn" onClick={again}>{t.end.again}</button>
        <button className="btn" onClick={stay}>{t.stayHere}</button>
      </div>
    </dialog>
  );
}
