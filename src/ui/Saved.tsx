import type { Note } from '../core/notes';
import { Icon } from './Icon';

/** Saved sentences and bookmarks, newest place in the book last. */
export function NoteList({ notes, open, remove }: { notes: Note[]; open(n: Note): void; remove(n: Note): void }) {
  return (
    <ul className="notes">
      {notes.map((n) => (
        <li key={n.id}>
          <button className="note" onClick={() => open(n)}>
            <Icon name={n.kind === 'bookmark' ? 'bookmark' : 'quote'} size={18} />
            <span><q>{n.text}</q>{n.chapter && <small>{n.chapter}</small>}</span>
          </button>
          <button className="icon" aria-label={n.kind === 'bookmark' ? 'Remove bookmark' : 'Remove sentence'} title="Remove" onClick={() => remove(n)}><Icon name="close" size={16} /></button>
        </li>
      ))}
    </ul>
  );
}
