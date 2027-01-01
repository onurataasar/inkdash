import type { FlatWords } from './model';
import { nextSentence, sentenceStart } from './rsvp';

/** A place or a sentence the reader saved. `from` and `to` are word indexes. */
export interface Note {
  id: string;
  kind: 'bookmark' | 'sentence';
  from: number;
  to: number;
  text: string;
  chapter: string;
  createdAt: number;
}

/** First word and the word after the last of the sentence around `word`. */
export function sentenceRange(words: FlatWords, word: number): [number, number] {
  const from = sentenceStart(words, word);
  const next = nextSentence(words, word);
  return [from, next > word ? next : words.text.length];
}

/**
 * The word the reader means when a key is pressed during playback: pressing
 * takes about 0.6 seconds, and the text has moved on by then.
 */
export function wordBeforeReaction(word: number, wpm: number): number {
  return Math.max(0, word - Math.round((wpm / 60) * 0.6));
}

export function makeNote(words: FlatWords, kind: Note['kind'], [from, to]: [number, number], chapter: string, at?: number): Note {
  return {
    id: crypto.randomUUID(), kind, from: at ?? from, to,
    text: words.text.slice(from, to).filter(Boolean).join(' '), chapter, createdAt: Date.now(),
  };
}

/** Adds the note, or removes the same one when it is already there. */
export function toggleNote(notes: Note[], note: Note): { notes: Note[]; added: boolean } {
  const same = (n: Note) => n.kind === note.kind && (n.kind === 'sentence' ? n.from === note.from && n.to === note.to : n.from >= note.from && n.from < note.to || note.from >= n.from && note.from < n.to);
  if (notes.some(same)) return { notes: notes.filter((n) => !same(n)), added: false };
  return { notes: [...notes, note].sort((a, b) => a.from - b.from), added: true };
}
