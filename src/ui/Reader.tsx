import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chapterEnd, flattenWords, tocAt, type BookContent, type BookMeta } from '../core/model';
import { pageOf } from '../core/pdf-text';
import { formatMinutes } from '../core/rsvp';
import { PAGE_SIZE, type Settings } from '../core/settings';
import { makeNote, sentenceRange, toggleNote, wordBeforeReaction, type Note } from '../core/notes';
import { dayKey, pageTime } from '../core/stats';
import { store } from '../platform';
import type { Mode, SetSettings } from './App';
import { FastMode } from './FastMode';
import { Icon } from './Icon';
import { PageMode } from './PageMode';
import { NoteList } from './Saved';
import { PdfMode } from './PdfMode';
import { SettingsPanel } from './SettingsPanel';

interface Props {
  book: BookMeta; startMode: Mode; startWord?: number; notify(text: string): void; settings: Settings; change: SetSettings;
  update(id: string, patch: Partial<BookMeta>): void; close(): void;
}
/** The words the reader has selected in the page, if any. */
function selectedWords(): [number, number] | null {
  const s = getSelection();
  if (!s?.toString().trim()) return null;
  const ws = [...document.querySelectorAll<HTMLElement>('.flow [data-w]')].filter((el) => s.containsNode(el, true)).map((el) => Number(el.dataset.w));
  return ws.length ? [ws[0], ws.at(-1)! + 1] : null;
}

export interface Place { word: number; page?: number }

export function Reader({ book, startMode, startWord, notify, settings, change, update, close }: Props) {
  const [content, setContent] = useState<BookContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>(startMode);
  const [panel, setPanel] = useState<'toc' | 'settings' | null>(null);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<Place>(startWord === undefined ? { word: book.position, page: book.page } : { word: startWord });
  /** Changes when something other than the mode itself moved the place. */
  const [jump, setJump] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tab, setTab] = useState<'toc' | 'saved'>('toc');
  /** Where the reader was before jumping away, to offer the way back. */
  const [origin, setOrigin] = useState<Place | null>(() => (startWord === undefined || !book.position ? null : { word: book.position, page: book.page }));

  useEffect(() => {
    store.content(book.id).then(setContent, () => setFailed(true));
    void store.notes(book.id).then(setNotes);
  }, [book.id]);
  const words = useMemo(() => content && flattenWords(content), [content]);

  const chapter = content ? content.toc[tocAt(content, place.word)]?.title ?? '' : undefined;
  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;

  // Saving: at most once a second while reading, and at once on leaving.
  const latest = useRef<{ place: Place; finished?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tally = useRef({ words: 0, ms: 0 });
  const flush = useCallback(() => {
    const t = tally.current;
    if (t.words) void store.addReading(dayKey(new Date()), t.words, t.ms);
    tally.current = { words: 0, ms: 0 };
    clearTimeout(timer.current);
    timer.current = undefined;
    const l = latest.current;
    latest.current = null;
    if (l) update(book.id, { position: l.place.word, page: l.place.page, finished: l.finished, openedAt: Date.now(), chapter: chapterRef.current });
  }, [book.id, update]);
  const save = useCallback((next: Place, finished?: boolean) => {
    latest.current = { place: next, finished: finished ?? latest.current?.finished };
    timer.current ??= setTimeout(flush, 1000);
  }, [flush]);
  useEffect(() => {
    addEventListener('pagehide', flush);
    return () => { removeEventListener('pagehide', flush); flush(); };
  }, [flush]);

  const move = useCallback((next: Place, finished = false) => { setPlace(next); save(next, finished); }, [save]);
  const jumpTo = useCallback((word: number, page?: number) => {
    const p = page ?? (content?.pageStarts ? pageOf(content, word) : undefined);
    move({ word, page: p });
    setJump((j) => j + 1);
  }, [content, move]);
  const moveWord = useCallback((word: number, finished?: boolean) => {
    move({ word, page: content?.pageStarts ? pageOf(content, word) : undefined }, finished);
  }, [content, move]);

  const read = useCallback((n: number, ms: number) => { tally.current.words += n; tally.current.ms += ms; }, []);
  // Pages count when they were open long enough to be read.
  const opened = useRef(0);
  useEffect(() => { opened.current = performance.now(); }, [mode, jump]);
  const turned = useCallback((n: number) => {
    const now = performance.now();
    const ms = pageTime(n, now - opened.current);
    if (ms) read(n, ms);
    opened.current = now;
  }, [read]);

  /** Saves or removes the sentence, or the bookmark, at the current place. */
  const keep = (kind: Note['kind']) => {
    if (!words?.text.length) return;
    let range = sentenceRange(words, playing ? wordBeforeReaction(place.word, settings.wpm) : place.word);
    const picked = kind === 'sentence' && !playing ? selectedWords() : null;
    if (picked) { range = picked; getSelection()?.removeAllRanges(); }
    const { notes: next, added } = toggleNote(notes, makeNote(words, kind, range, chapter ?? '', kind === 'bookmark' && !playing ? place.word : undefined));
    setNotes(next);
    void store.saveNotes(book.id, next);
    notify(kind === 'bookmark' ? (added ? 'Bookmark added' : 'Bookmark removed') : added ? 'Sentence saved' : 'Sentence removed');
  };
  const leap = (word: number) => { setOrigin(place); jumpTo(word); setPanel(null); };
  const saved = useMemo(() => notes.filter((n) => n.kind === 'sentence').map((n): [number, number] => [n.from, n.to]), [notes]);
  const marked = words?.text.length ? sentenceRange(words, place.word) : [0, 0];
  const isKept = (kind: Note['kind']) => notes.some((n) => n.kind === kind && n.from < marked[1] && n.to > marked[0]);
  // Once the reader has read on from the new place, the way back goes away.
  const since = useRef(0);
  useEffect(() => { since.current = place.word; }, [origin]);
  useEffect(() => { if (origin && Math.abs(place.word - since.current) > 400) setOrigin(null); }, [origin, place.word]);

  const canFast = !!words && words.text.length > 0;
  const shownMode: Mode = canFast ? mode : 'page';
  const swap = useCallback((m: Mode) => { setPlaying(false); setMode(m); setJump((j) => j + 1); }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).matches('input:not([type=range]), select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (panel) setPanel(null);
        else if (document.fullscreenElement) void document.exitFullscreen();
        else if (playing) setPlaying(false);
        else close();
      } else if (e.key === 'Tab') return;
      else if (e.key === 'm' || e.key === 'M') { if (canFast) swap(shownMode === 'fast' ? 'page' : 'fast'); }
      else if (e.key === 'c' || e.key === 'C') { setPlaying(false); setPanel((x) => (x === 'toc' ? null : 'toc')); }
      else if (e.key === 's' || e.key === 'S') { if (!e.repeat) keep('sentence'); }
      else if (e.key === 'b' || e.key === 'B') { if (!e.repeat) keep('bookmark'); }
      else if ((e.key === 'p' || e.key === 'P') && shownMode === 'fast') change({ showPage: !settings.showPage });
      else if (e.key === 'F11' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (failed) {
    return <div className="reader"><div className="blank"><p>This book’s files could not be read. Remove it from the library and add it again.</p>
      <button className="btn" onClick={close}>Back to library</button></div></div>;
  }
  if (!content || !words) return <div className="reader" />;

  const entry = tocAt(content, place.word);
  const scanned = content.words === 0;
  const pages = content.pageStarts?.length ?? 1;
  const at = scanned ? (place.page ?? 0) / Math.max(1, pages - 1) : place.word / Math.max(1, content.words - 1);

  const original = book.format === 'pdf' && (settings.pdfView === 'original' || scanned);
  const size = (by: number) => change({ pageSize: Math.max(PAGE_SIZE.min, Math.min(PAGE_SIZE.max, settings.pageSize + by)) });
  const progress = (
    <div className="progress">
      <span>{Math.floor(at * 100)}%{shownMode === 'page' && ' read'}</span>
      <input type="range" aria-label="Place in book" min={0} max={1000} value={Math.round(at * 1000)}
        style={{ '--fill': `${at * 100}%` } as React.CSSProperties}
        onChange={(e) => {
          const f = Number(e.target.value) / 1000;
          if (scanned) jumpTo(0, Math.round(f * (pages - 1))); else jumpTo(Math.round(f * (content.words - 1)));
        }} onKeyDown={(e) => { if (e.key.startsWith('Arrow')) e.preventDefault(); }} />
      {!scanned && <span className="left">
        {content.toc.length > 1 && <>{formatMinutes((chapterEnd(content, place.word) - place.word) / settings.wpm)} in chapter, </>}
        {formatMinutes((content.words - place.word) / settings.wpm)} in book
      </span>}
    </div>
  );

  return (
    <div className="reader" data-playing={playing} data-mode={shownMode}>
      <header className="bar-top">
        <button className="round" aria-label="Back to library" title="Back to library (Esc)" onClick={close}><Icon name="back" size={22} /></button>
        <div className="name"><span lang={book.lang}>{book.title}</span> <span className="chap" lang={book.lang}>{chapter}</span></div>
        {shownMode === 'fast' ? (
          <div className="row colour" role="group" aria-label="Colour">
            <span>Colour</span>
            <button className="btn" aria-pressed={settings.highlight === 'letter'} onClick={() => change({ highlight: 'letter' })}>One letter</button>
            <button className="btn" aria-pressed={settings.highlight === 'all'} onClick={() => change({ highlight: 'all' })}>Every word</button>
          </div>
        ) : !original && (
          <div className="row">
            <button className="round small" aria-label="Smaller text" onClick={() => size(-1)}>A</button>
            <button className="round large" aria-label="Larger text" onClick={() => size(1)}>A</button>
          </div>
        )}
        <div className="row tools">
          {shownMode === 'fast' && <button className="icon" aria-label="Show the page" title="Show the page (P)" aria-pressed={settings.showPage} onClick={() => change({ showPage: !settings.showPage })}><Icon name="book" /></button>}
          {!scanned && <>
            <button className="icon" aria-label="Save sentence" title="Save sentence (S)" aria-pressed={isKept('sentence')} onPointerDown={(e) => e.preventDefault()} onClick={() => keep('sentence')}><Icon name="quote" /></button>
            <button className="icon" aria-label="Bookmark" title="Bookmark (B)" aria-pressed={isKept('bookmark')} onClick={() => keep('bookmark')}><Icon name="bookmark" /></button>
          </>}
          <button className="icon" aria-label="Contents" title="Contents and saved (C)" aria-expanded={panel === 'toc'} onClick={() => { setPlaying(false); setPanel(panel === 'toc' ? null : 'toc'); }}><Icon name="list" /></button>
          <button className="icon" aria-label="Reading settings" title="Reading settings" aria-expanded={panel === 'settings'} onClick={() => { setPlaying(false); setPanel(panel === 'settings' ? null : 'settings'); }}><Icon name="sliders" /></button>
          <button className="icon" aria-label="Full screen" title="Full screen (F)" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}><Icon name="full" /></button>
        </div>
        {shownMode === 'fast'
          ? <button className="link" title="Switch mode (M)" onClick={() => swap('page')}>Switch to pages</button>
          : canFast && <button className="btn primary" title="Switch mode (M)" onClick={() => swap('fast')}><Icon name="play" />Read fast from here</button>}
      </header>

      {shownMode === 'fast'
        ? <FastMode id={book.id} content={content} words={words} lang={book.lang} start={place.word} jump={jump} settings={settings} change={change}
            playing={playing} setPlaying={setPlaying} move={moveWord} read={read} progress={progress} />
        : original
          ? <PdfMode id={book.id} content={content} place={place} jump={jump} move={move} turned={turned} />
          : <PageMode id={book.id} content={content} words={words} lang={book.lang} start={place.word} jump={jump} settings={settings} move={moveWord} turned={turned} saved={saved} />}

      {shownMode === 'page' && <footer className="bar-bottom">{progress}</footer>}

      {origin && !playing && !panel && (
        <div className="return">
          <button onClick={() => { jumpTo(origin.word, origin.page); setOrigin(null); }}>Back to where you were ({Math.floor((origin.word / Math.max(1, content.words - 1)) * 100)}%)</button>
          <button className="icon" aria-label="Stay here" onClick={() => setOrigin(null)}><Icon name="close" size={16} /></button>
        </div>
      )}
      {panel && <div className="scrim" onClick={() => setPanel(null)} />}
      {panel === 'toc' && (
        <aside className="panel" aria-label="Contents">
          <div className="seg" role="group" aria-label="List">
            <button aria-pressed={tab === 'toc'} onClick={() => setTab('toc')}>Contents</button>
            <button aria-pressed={tab === 'saved'} onClick={() => setTab('saved')}>Saved</button>
          </div>
          {tab === 'saved' && (notes.length
            ? <NoteList notes={notes} open={(n) => leap(n.from)} remove={(n) => { const left = notes.filter((x) => x.id !== n.id); setNotes(left); void store.saveNotes(book.id, left); }} />
            : <p className="hint">Press S to save the sentence you are reading, or B to bookmark your place.</p>)}
          {tab === 'toc' && <>{content.toc.length === 0 && <p className="hint">This book has no chapter list. Use the bar at the bottom to move around.</p>}
          <ol className="toc">
            {content.toc.map((t, i) => (
              <li key={i}><button aria-current={i === entry} style={{ paddingLeft: 12 + Math.min(t.depth, 4) * 16 }}
                ref={i === entry ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
                onClick={() => leap(Math.min(t.word, Math.max(0, content.words - 1)))}>{t.title}</button></li>
            ))}
          </ol></>}
        </aside>
      )}
      {panel === 'settings' && <SettingsPanel settings={settings} change={change} mode={shownMode} pdf={book.format === 'pdf' && !scanned} />}
    </div>
  );
}
