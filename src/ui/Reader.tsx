import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { contentsFromText, poorContents } from '../core/contents';
import { Finder, type Match } from '../core/find';
import { chapterName } from '../core/text';
import { chapterEnd, countWords, flattenWords, sectionAt, tocAt, type BookContent, type BookMeta } from '../core/model';
import { pageOf } from '../core/pdf-text';
import { formatMinutes, sentenceStart } from '../core/rsvp';
import { onGas } from './pad';
import type { Settings } from '../core/settings';
import { makeNote, sentenceRange, toggleNote, wordBeforeReaction, type Note } from '../core/notes';
import { dayKey, pageTime } from '../core/stats';
import { desktop, store } from '../platform';
import type { Mode, SetSettings } from './App';
import { FastMode } from './FastMode';
import { Icon } from './Icon';
import { BookMode } from './BookMode';
import { End } from './End';
import { readAgain } from '../core/import';
import { FindPanel } from './FindPanel';
import { Lightbox } from './Lightbox';
import { Lookup, Picked, useSelection, type Ask } from './Lookup';
import { SoundPanel, useSounds } from './SoundPanel';
import { bookLanguage, canLookUp, clean } from '../core/lookup';
import { Minimap } from './Minimap';
import { typing } from './keys';
import { pageOfWord, type Numbers } from './pages';
import { PadHints } from './PadHints';
import { NoteList } from './Saved';
import { PdfMode } from './PdfMode';
import { SettingsPanel } from './SettingsPanel';
import { t } from '../text';

interface Props {
  book: BookMeta; startMode: Mode; startWord?: number; notify(text: string): void; settings: Settings; change: SetSettings;
  update(id: string, patch: Partial<BookMeta>): void; close(): void; next?: BookMeta; openNext(b: BookMeta): void;
}
/** The words the reader has selected in the page, if any. */
function selectedWords(): [number, number] | null {
  const s = getSelection();
  if (!s?.toString().trim()) return null;
  const ws = [...document.querySelectorAll<HTMLElement>('.flow [data-w]')].filter((el) => s.containsNode(el, true)).map((el) => Number(el.dataset.w));
  return ws.length ? [ws[0], ws.at(-1)! + 1] : null;
}

/** The text of a note that starts at a word. */
function noteAt(content: BookContent, word: number): string {
  const s = content.sections[sectionAt(content, word)];
  let at = s.start, text = '';
  for (const b of s.blocks) {
    const end = at + countWords(b.t);
    // The number can stand in a paragraph of its own, above the note.
    if (end > word && b.t.trim()) { text += `${text && ' '}${b.t}`; if (text.length > 12) break; }
    at = end;
  }
  return text.length > 1200 ? `${text.slice(0, 1200).trimEnd()}…` : text;
}

export interface Place { word: number; page?: number }

export function Reader({ book, startMode, startWord, notify, settings, change, update, close, next, openNext }: Props) {
  const [raw, setContent] = useState<BookContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>(startMode);
  const [panel, setPanel] = useState<'toc' | 'settings' | 'find' | 'sound' | null>(null);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<Place>(startWord === undefined ? { word: book.position, page: book.page } : { word: startWord });
  /** Changes when something other than the mode itself moved the place. */
  const [jump, setJump] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tab, setTab] = useState<'toc' | 'saved'>('toc');
  /** Where the reader was before jumping away, to offer the way back. */
  const [origin, setOrigin] = useState<Place | null>(() => (startWord === undefined || !book.position ? null : { word: book.position, page: book.page }));

  useEffect(() => {
    store.content(book.id).then(async (c) => {
      const better = await readAgain(book, c, () => store.original(book.id)).catch(() => null);
      if (better) void store.saveContent(book.id, better);
      setContent(better ?? c);
    }).catch(() => setFailed(true));
    void store.notes(book.id).then(setNotes);
  }, [book.id]);
  const words = useMemo(() => raw && flattenWords(raw), [raw]);
  // Some books come without a usable chapter list. Then one is made from the text.
  const made = useMemo(() => (raw ? contentsFromText(raw) : []), [raw]);
  const choice = book.contents ?? (raw && made.length >= 2 && (book.format === 'txt' || (made.length > raw.toc.length && poorContents(raw))) ? 'text' : 'book');
  const content = useMemo(() => raw && (choice === 'text' ? { ...raw, toc: made } : raw), [raw, made, choice]);
  const [query, setQuery] = useState('');
  /** Where the last search matched, for the map. */
  const [hits, setHits] = useState<number[]>([]);
  const [found, setFound] = useState<Match | null>(null);
  const finder = useMemo(() => (raw && panel === 'find' ? new Finder(raw) : null), [raw, panel === 'find']);
  const [numbers, setNumbers] = useState<Numbers>([]);
  const [picture, setPicture] = useState('');
  /** Words on the open pages, in page mode. */
  const [open, setOpen] = useState<[number, number]>([0, 0]);
  const shown = useCallback((a: number, b: number) => setOpen((o) => (o[0] === a && o[1] === b ? o : [a, b])), []);

  const chapter = content ? chapterName(content.toc[tocAt(content, place.word)]?.title ?? '', book.lang) : undefined;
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
    if (l) update(book.id, { position: l.place.word, page: l.place.page, ...(l.finished && { finished: true }), openedAt: Date.now(), chapter: chapterRef.current });
  }, [book.id, update]);
  const save = useCallback((next: Place, finished?: boolean) => {
    latest.current = { place: next, finished: finished || latest.current?.finished };
    timer.current ??= setTimeout(flush, 1000);
  }, [flush]);
  useEffect(() => {
    addEventListener('pagehide', flush);
    return () => { removeEventListener('pagehide', flush); flush(); };
  }, [flush]);

  const [ended, setEnded] = useState(false);
  const move = useCallback((next: Place, finished = false) => { setPlace(next); save(next, finished); if (finished) setEnded(true); }, [save]);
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
    notify(kind === 'bookmark' ? (added ? t.read.bookmarkAdded : t.read.bookmarkRemoved) : added ? t.read.sentenceSaved : t.read.sentenceRemoved);
  };
  const bookmark = () => {
    // On open pages the button stands for any bookmark on them, as the ribbon does.
    const here = shownMode === 'page' && !original ? notes.filter((n) => n.kind === 'bookmark' && n.from >= open[0] && n.from < open[1]) : [];
    if (!here.length) { keep('bookmark'); return; }
    const left = notes.filter((n) => !here.includes(n));
    setNotes(left);
    void store.saveNotes(book.id, left);
    notify(t.read.bookmarkRemoved);
  };
  const leap = (word: number) => { setOrigin(place); jumpTo(word); setPanel(null); };
  /** A note shown where its number was clicked. */
  const [note, setNote] = useState<{ text: string; word?: number; x: number; y: number } | null>(null);
  const follow = (e: React.MouseEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-to]');
    if (!el || !content || getSelection()?.toString()) return;
    e.preventDefault();
    e.stopPropagation();
    setPlaying(false);
    const to = el.dataset.to!, r = el.getBoundingClientRect(), spot = { x: r.left + r.width / 2, y: r.bottom };
    if (/^(?:https?|mailto):/i.test(to)) { desktop.openLink(to); return; }
    if (to.startsWith('text:')) { setNote({ text: to.slice(5), ...spot }); return; }
    if (to.startsWith('page:')) { const n = Number(to.slice(5)); setOrigin(place); jumpTo(content.pageStarts?.[n] ?? 0, n); return; }
    const word = Number(to), from = Number(el.closest<HTMLElement>('[data-w]')?.dataset.w ?? 0);
    // A note number further on in the book shows the note here. Anything else goes there.
    const text = word > from && /^[[(]?(?:\d{1,4}|[a-z]|[ivxl]+|[*†‡§¶]+)[\])]?\.?$/i.test(el.textContent!.trim()) ? noteAt(content, word) : '';
    if (text) setNote({ text, word, ...spot }); else leap(word);
  };
  const marked = words?.text.length ? sentenceRange(words, place.word) : [0, 0];
  const isMarked = () => (shownMode === 'page' && !original ? notes.some((n) => n.kind === 'bookmark' && n.from >= open[0] && n.from < open[1]) : isKept('bookmark'));
  const isKept = (kind: Note['kind']) => notes.some((n) => n.kind === kind && n.from < marked[1] && n.to > marked[0]);
  // Once the reader has read on from the new place, the way back goes away.
  const since = useRef(0);
  useEffect(() => { since.current = place.word; }, [origin]);
  useEffect(() => { if (origin && Math.abs(place.word - since.current) > 400) setOrigin(null); }, [origin, place.word]);

  // Words looked up outside the book, only when the reader asks.
  const [picked, unpick] = useSelection((w) => !!words && sentenceStart(words, w) === w);
  const [looked, setLooked] = useState<Ask | null>(null);
  const language = useMemo(() => (raw ? bookLanguage(raw, book.lang, t.code) : t.code), [raw, book.lang]);
  const look = () => {
    if (picked) { if (canLookUp(picked.text)) { setLooked(picked); unpick(); } return; }
    if (shownMode !== 'fast' || !words) return;
    setPlaying(false);
    const text = clean(words.text[place.word] ?? ''), r = document.querySelector('.stage .word')?.getBoundingClientRect();
    if (text && r) setLooked({ text, inside: sentenceStart(words, place.word) !== place.word, x: (r.left + r.right) / 2, top: r.top, bottom: r.bottom });
  };

  const canFast = !!words && words.text.length > 0;
  const shownMode: Mode = canFast ? mode : 'page';
  const scanned = !!content && content.words === 0;
  const original = book.format === 'pdf' && (settings.pdfView === 'original' || scanned);
  const show = (name: 'toc' | 'settings' | 'find' | 'sound') => { setPlaying(false); setPanel((x) => (x === name ? null : name)); };
  const swap = useCallback((m: Mode) => { setPlaying(false); setLanded(false); setGentle(false); setMode(m); setJump((j) => j + 1); }, []);

  // A pause opens the page with the sentence marked. Reading goes on from the start of that sentence.
  const [landed, setLanded] = useState(false);
  const [gentle, setGentle] = useState(false);
  const land = () => { if (settings.landing !== 'page' || settings.showPage) return; swap('page'); setLanded(true); spot.current = place.word; };
  // Leafing to other pages and back brings the marked sentence back.
  const spot = useRef(0);
  const left = useRef(false);
  useEffect(() => {
    if (!landed) { left.current = false; return; }
    const here = spot.current >= open[0] && spot.current < open[1];
    if (!here) { left.current = true; return; }
    if (!left.current) return;
    left.current = false;
    // The page sets its own first word as the place right after it opens.
    const t = setTimeout(() => moveWord(spot.current));
    return () => clearTimeout(t);
  }, [open, landed]);
  const resume = () => {
    if (!words) return;
    swap('fast');
    moveWord(sentenceStart(words, place.word));
    setGentle(true);
    setPlaying(true);
  };
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  useEffect(() => {
    if (!landed) return;
    // Before the page's own keys, where Space turns the page.
    const key = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.shiftKey || typing(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) resumeRef.current();
    };
    const up = (e: KeyboardEvent) => { if (e.key === ' ') e.preventDefault(); };
    addEventListener('keydown', key, true);
    addEventListener('keyup', up, true);
    const off = onGas((held) => { if (held) resumeRef.current(); });
    return () => { removeEventListener('keydown', key, true); removeEventListener('keyup', up, true); off(); };
  }, [landed]);

  useSounds(settings, panel === 'sound' ? 'always' : ended || !raw ? 'no' : shownMode === 'page' ? 'awhile' : playing ? 'always' : 'no');

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); if (!scanned) { setPlaying(false); setPanel('find'); } return; }
      if (e.key === 'Escape' && (panel || note || looked || picked)) { setPanel(null); setNote(null); setLooked(null); unpick(); return; }
      if (typing(e)) return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (playing) setPlaying(false);
        else close();
      } else if (e.key === 'Tab') return;
      else if (e.key === 'm' || e.key === 'M') { if (canFast) swap(shownMode === 'fast' ? 'page' : 'fast'); }
      else if (e.key === 'c' || e.key === 'C') show('toc');
      else if (e.key === 's' || e.key === 'S') { if (!e.repeat) keep('sentence'); }
      else if (e.key === 'b' || e.key === 'B') { if (!e.repeat) bookmark(); }
      else if ((e.key === 'p' || e.key === 'P') && shownMode === 'fast') change({ showPage: !settings.showPage });
      else if (e.key === 'l' || e.key === 'L') look();
      else if (e.key === 'o' || e.key === 'O') { if (settings.sounds.length) change({ soundOn: !settings.soundOn }); else show('sound'); }
      else if (e.key === 'n' || e.key === 'N') change({ minimap: !settings.minimap });
      else if ((e.key === 't' || e.key === 'T') && shownMode === 'fast') change({ keepText: !settings.keepText });
      else if (e.key === 'F11' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (failed) {
    return <div className="reader"><div className="blank"><p>{t.read.missing}</p>
      <button className="btn" onClick={close}>{t.backToLibrary}</button></div></div>;
  }
  if (!content || !words) return <div className="reader" />;

  const mapped = settings.minimap && content.words > 0;
  const pageWords = (n: number): [number, number] => [content.pageStarts?.[n] ?? 0, content.pageStarts?.[n + 1] ?? content.words];
  const entry = tocAt(content, place.word);
  const pages = content.pageStarts?.length ?? 1;
  const at = scanned ? (place.page ?? 0) / Math.max(1, pages - 1) : place.word / Math.max(1, content.words - 1);

  const pageLabel = (word: number) => {
    if (content.pageStarts) return t.page(pageOf(content, word) + 1);
    const n = pageOfWord(content, numbers, sectionAt(content, word), word);
    return n === null ? t.percent(Math.floor((word / content.words) * 100)) : t.page(n);
  };
  const progress = (
    <div className="progress">
      <span>{shownMode === 'page' ? t.read.done(t.percent(Math.floor(at * 100))) : t.percent(Math.floor(at * 100))}</span>
      <input type="range" aria-label={t.read.place} min={0} max={1000} value={Math.round(at * 1000)}
        style={{ '--fill': `${at * 100}%` } as React.CSSProperties}
        onChange={(e) => {
          const f = Number(e.target.value) / 1000;
          if (scanned) jumpTo(0, Math.round(f * (pages - 1))); else jumpTo(Math.round(f * (content.words - 1)));
        }} onKeyDown={(e) => { if (e.key.startsWith('Arrow')) e.preventDefault(); }} />
      {!scanned && <span className="left">
        {t.left(content.toc.length > 1 ? formatMinutes((chapterEnd(content, place.word) - place.word) / settings.wpm) : null, formatMinutes((content.words - place.word) / settings.wpm))}
      </span>}
    </div>
  );

  return (
    <div className="reader" data-playing={playing} data-mode={shownMode} data-landed={landed} data-map={mapped} onClickCapture={follow}>
      <header className="bar-top">
        <div className="side"><button className="btn back" title={t.read.backHint} aria-label={t.backToLibrary} onClick={close}><Icon name="back" size={22} /><span>{t.library}</span></button></div>
        <div className="titles">
          <strong lang={book.lang} title={book.title}>{book.title}</strong>
          <button className="chap" title={t.read.contentsHint} aria-expanded={panel === 'toc'} onClick={() => show('toc')}><span lang={chapter ? book.lang : undefined}>{chapter || t.read.contents}</span><Icon name="down" size={16} /></button>
        </div>
        <div className="side end">
          {shownMode === 'fast' && <div className="row colour" role="group" aria-label={t.read.colour}>
            <button className="btn" aria-pressed={settings.highlight === 'letter'} onClick={() => change({ highlight: 'letter' })}>{t.read.oneLetter}</button>
            <button className="btn" aria-pressed={settings.highlight === 'all'} onClick={() => change({ highlight: 'all' })}>{t.read.everyWord}</button>
          </div>}
          <div className="tools">
            {shownMode === 'fast' && <>
              <button className="icon" aria-label={t.read.keepText} title={t.read.keepTextHint} aria-pressed={settings.keepText} onClick={() => change({ keepText: !settings.keepText })}><Icon name="text" /></button>
              <button className="icon" aria-label={t.read.showPage} title={t.read.showPageHint} aria-pressed={settings.showPage} onClick={() => change({ showPage: !settings.showPage })}><Icon name="book" /></button>
            </>}
            {!scanned && <>
              <button className="icon" aria-label={t.read.search} title={t.read.searchHint} aria-expanded={panel === 'find'} onClick={() => show('find')}><Icon name="search" /></button>
              <button className="icon" aria-label={t.read.saveSentence} title={t.read.saveSentenceHint} aria-pressed={isKept('sentence')} onPointerDown={(e) => e.preventDefault()} onClick={() => keep('sentence')}><Icon name="quote" /></button>
              <button className="icon" data-do="bookmark" aria-label={t.read.bookmark} title={t.read.bookmarkHint} aria-pressed={isMarked()} onClick={bookmark}><Icon name="bookmark" /></button>
            </>}
            <button className="icon" aria-label={t.sound.title} title={t.sound.hintKey} aria-pressed={settings.soundOn} aria-expanded={panel === 'sound'} onClick={() => show('sound')}><Icon name="sound" /></button>
            <button className="icon" data-do="settings" aria-label={t.read.settings} title={t.read.settingsHint} aria-expanded={panel === 'settings'} onClick={() => show('settings')}><b aria-hidden="true">Aa</b></button>
            <button className="icon" data-do="full" aria-label={t.read.full} title={t.read.fullHint} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}><Icon name="full" /></button>
          </div>
          {shownMode === 'fast'
            ? <button className="btn swap" aria-label={t.read.toPages} title={t.read.toPagesHint} onClick={() => swap('page')}><Icon name="book" /><span>{t.read.pages}</span></button>
            : landed ? <button className="btn primary swap" aria-label={t.keepReadingFast} title={t.read.keepReadingHint} onClick={resume}><Icon name="play" /><span>{t.read.keepReading}</span></button>
            : canFast && <button className="btn primary swap" aria-label={t.read.fastFromHere} title={t.read.fastFromHereHint} onClick={() => swap('fast')}><Icon name="play" /><span>{t.readFast}</span></button>}
        </div>
      </header>

      {shownMode === 'fast'
        ? <FastMode id={book.id} content={content} words={words} lang={book.lang} start={place.word} jump={jump} settings={settings} change={change}
            playing={playing} setPlaying={setPlaying} land={land} gentle={gentle} move={moveWord} read={read} progress={progress} />
        : original
          ? <PdfMode id={book.id} content={content} place={place} jump={jump} move={move} turned={turned} />
          : <BookMode id={book.id} content={content} words={words} lang={book.lang} start={place.word} jump={jump} settings={settings} done={at} notes={notes} found={found}
              move={moveWord} turned={turned} shown={shown} numbered={setNumbers} zoom={setPicture} />}

      {mapped && <Minimap content={content} place={place.word} notes={notes} hits={hits} theme={settings.theme} lang={book.lang}
        open={shownMode === 'fast' ? [marked[0], marked[1]] : original ? pageWords(place.page ?? 0) : open}
        about={(word) => ({ chapter: chapterName(content.toc[tocAt(content, word)]?.title ?? '', book.lang), page: pageLabel(word), text: `${words.text.slice(sentenceStart(words, word), sentenceStart(words, word) + 18).join(' ')}…` })}
        jump={(word, first) => { setPlaying(false); if (first) setOrigin((o) => o ?? place); jumpTo(word); }} />}
      <PadHints place={landed ? 'landed' : shownMode} />
      {shownMode === 'page' && <footer className="bar-bottom">{progress}</footer>}

      {origin && !playing && !panel && (
        <div className="return">
          <button onClick={() => { jumpTo(origin.word, origin.page); setOrigin(null); }}>{t.read.wayBack(t.percent(Math.floor((origin.word / Math.max(1, content.words - 1)) * 100)))}</button>
          <button className="icon" aria-label={t.stayHere} onClick={() => setOrigin(null)}><Icon name="close" size={16} /></button>
        </div>
      )}
      {panel && <div className="scrim" onClick={() => setPanel(null)} />}
      {note && <><div className="scrim" onClick={() => setNote(null)} />
        <aside className="panel footnote" aria-label={t.read.note} style={{ left: Math.max(16, Math.min(innerWidth - 416, note.x - 200)), ...(note.y > innerHeight * 0.6 ? { bottom: innerHeight - note.y + 34 } : { top: note.y + 10 }) }}>
          <p lang={book.lang}>{note.text}</p>
          {note.word !== undefined && <button className="link" onClick={() => { setNote(null); leap(note.word!); }}>{t.read.toNote}</button>}
        </aside></>}
      {picked && !looked && !panel && <Picked ask={picked} lang={language} look={look} />}
      {looked && <Lookup ask={looked} lang={language} close={() => setLooked(null)} />}
      {panel === 'sound' && <SoundPanel settings={settings} change={change} />}
      {ended && <End book={book} saved={notes.filter((n) => n.kind === 'sentence').length} next={next} open={openNext} close={close} stay={() => setEnded(false)}
        again={() => { setEnded(false); setOrigin(null); jumpTo(book.start ?? 0); }} />}
      {picture && <Lightbox src={picture} close={() => setPicture('')} />}
      {panel === 'find' && finder && <FindPanel finder={finder} query={query} setQuery={(q) => { setQuery(q); setFound(null); }} page={pageLabel} open={(m) => { setFound(m); leap(m.word); }} matched={setHits} />}
      {panel === 'toc' && (
        <aside className="panel contents" aria-label={t.read.contents}>
          <div className="seg" role="group" aria-label={t.read.list}>
            <button aria-pressed={tab === 'toc'} onClick={() => setTab('toc')}>{t.read.contents}</button>
            <button aria-pressed={tab === 'saved'} onClick={() => setTab('saved')}>{t.read.saved}</button>
          </div>
          {tab === 'saved' && (notes.length
            ? <NoteList notes={notes} open={(n) => leap(n.from)} remove={(n) => { const left = notes.filter((x) => x.id !== n.id); setNotes(left); void store.saveNotes(book.id, left); }} />
            : <p className="hint">{t.read.nothingSaved}</p>)}
          {tab === 'toc' && made.length >= 2 && raw && raw.toc.length > 0 && book.format !== 'txt' && (choice === 'text' || poorContents(raw)) && <p className="hint swapper">
            {choice === 'text' ? t.read.fromText : t.read.fromBook} <button className="link" onClick={() => update(book.id, { contents: choice === 'text' ? 'book' : 'text' })}>{choice === 'text' ? t.read.useBook : t.read.useText}</button>
          </p>}
          {tab === 'toc' && <>{content.toc.length === 0 && <p className="hint">{t.read.noContents}</p>}
          <ol className="toc">
            {content.toc.map((t, i) => (
              <li key={i}><button aria-current={i === entry} style={{ paddingLeft: 12 + Math.min(t.depth, 4) * 16 }}
                ref={i === entry ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
                onClick={() => leap(Math.min(t.word, Math.max(0, content.words - 1)))}>{chapterName(t.title, book.lang)}</button></li>
            ))}
          </ol></>}
        </aside>
      )}
      {panel === 'settings' && <SettingsPanel settings={settings} change={change} mode={shownMode} pdf={book.format === 'pdf' && !scanned} />}
    </div>
  );
}
