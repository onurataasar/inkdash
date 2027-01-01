import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flattenWords, tocAt, type BookContent, type BookMeta } from '../core/model';
import { pageOf } from '../core/pdf-text';
import { formatMinutes } from '../core/rsvp';
import type { Settings } from '../core/settings';
import { store } from '../platform';
import type { Mode, SetSettings } from './App';
import { FastMode } from './FastMode';
import { Icon } from './Icon';
import { PageMode } from './PageMode';
import { PdfMode } from './PdfMode';
import { SettingsPanel } from './SettingsPanel';

interface Props {
  book: BookMeta; startMode: Mode; settings: Settings; change: SetSettings;
  update(id: string, patch: Partial<BookMeta>): void; close(): void;
}
export interface Place { word: number; page?: number }

export function Reader({ book, startMode, settings, change, update, close }: Props) {
  const [content, setContent] = useState<BookContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>(startMode);
  const [panel, setPanel] = useState<'toc' | 'settings' | null>(null);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<Place>({ word: book.position, page: book.page });
  /** Changes when something other than the mode itself moved the place. */
  const [jump, setJump] = useState(0);

  useEffect(() => {
    store.content(book.id).then(setContent, () => setFailed(true));
  }, [book.id]);
  const words = useMemo(() => content && flattenWords(content), [content]);

  // Saving: at most once a second while reading, and at once on leaving.
  const latest = useRef<{ place: Place; finished?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const l = latest.current;
    latest.current = null;
    if (l) update(book.id, { position: l.place.word, page: l.place.page, finished: l.finished, openedAt: Date.now() });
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
      else if (e.key === 'F11' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [panel, playing, close, swap, shownMode, canFast]);

  if (failed) {
    return <div className="reader"><div className="blank"><p>This book’s files could not be read. Remove it from the library and add it again.</p>
      <button className="btn" onClick={close}>Back to library</button></div></div>;
  }
  if (!content || !words) return <div className="reader" />;

  const chapter = tocAt(content, place.word);
  const scanned = content.words === 0;
  const pages = content.pageStarts?.length ?? 1;
  const at = scanned ? (place.page ?? 0) / Math.max(1, pages - 1) : place.word / Math.max(1, content.words - 1);

  return (
    <div className="reader" data-playing={playing} data-mode={shownMode}>
      <header className="bar-top">
        <div className="row">
          <button className="icon" aria-label="Back to library" title="Back to library (Esc)" onClick={close}><Icon name="back" /></button>
          <span className="name" lang={book.lang}>{book.title}</span>
        </div>
        <div className="seg" role="group" aria-label="Reading mode">
          <button aria-pressed={shownMode === 'fast'} disabled={!canFast} title={canFast ? 'Switch mode (M)' : 'This PDF has no text, only pictures of pages'} onClick={() => swap('fast')}>Fast</button>
          <button aria-pressed={shownMode === 'page'} title="Switch mode (M)" onClick={() => swap('page')}>Pages</button>
        </div>
        <div className="row end">
          <button className="icon" aria-label="Full screen" title="Full screen (F)" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}><Icon name="full" /></button>
          <button className="icon" aria-label="Contents" title="Contents (C)" aria-expanded={panel === 'toc'} onClick={() => { setPlaying(false); setPanel(panel === 'toc' ? null : 'toc'); }}><Icon name="list" /></button>
          <button className="icon aa" aria-label="Reading settings" title="Reading settings" aria-expanded={panel === 'settings'} onClick={() => { setPlaying(false); setPanel(panel === 'settings' ? null : 'settings'); }}>Aa</button>
        </div>
      </header>

      {shownMode === 'fast'
        ? <FastMode content={content} words={words} lang={book.lang} start={place.word} jump={jump} settings={settings} change={change}
            playing={playing} setPlaying={setPlaying} move={moveWord} />
        : book.format === 'pdf' && (settings.pdfView === 'original' || scanned)
          ? <PdfMode id={book.id} content={content} place={place} jump={jump} move={move} />
          : <PageMode id={book.id} content={content} lang={book.lang} start={place.word} jump={jump} settings={settings} move={moveWord} />}

      <footer className="bar-bottom">
        <input type="range" aria-label="Place in book" min={0} max={1000} value={Math.round(at * 1000)}
          style={{ '--fill': `${at * 100}%` } as React.CSSProperties}
          onChange={(e) => {
            const f = Number(e.target.value) / 1000;
            if (scanned) jumpTo(0, Math.round(f * (pages - 1))); else jumpTo(Math.round(f * (content.words - 1)));
          }} onKeyDown={(e) => { if (e.key.startsWith('Arrow')) e.preventDefault(); }} />
        <div className="row facts">
          <span className="chap">{content.toc[chapter]?.title ?? ''}</span>
          <span>{Math.floor(at * 100)}%</span>
          <span className="left">{!scanned && `${formatMinutes((content.words - place.word) / settings.wpm)} left at ${settings.wpm} wpm`}</span>
        </div>
      </footer>

      {panel && <div className="scrim" onClick={() => setPanel(null)} />}
      {panel === 'toc' && (
        <aside className="panel" aria-label="Contents">
          <h2>Contents</h2>
          {content.toc.length === 0 && <p className="hint">This book has no chapter list. Use the bar at the bottom to move around.</p>}
          <ol className="toc">
            {content.toc.map((t, i) => (
              <li key={i}><button aria-current={i === chapter} style={{ paddingLeft: 12 + Math.min(t.depth, 4) * 16 }}
                ref={i === chapter ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
                onClick={() => { jumpTo(Math.min(t.word, Math.max(0, content.words - 1))); setPanel(null); }}>{t.title}</button></li>
            ))}
          </ol>
        </aside>
      )}
      {panel === 'settings' && <SettingsPanel settings={settings} change={change} mode={shownMode} pdf={book.format === 'pdf' && !scanned} />}
    </div>
  );
}
