import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Match } from '../core/find';
import { countWords, sectionAt, type BookContent, type FlatWords, type Section } from '../core/model';
import type { Note } from '../core/notes';
import { nextSentence, sentenceStart } from '../core/rsvp';
import { fontFamily, type Settings } from '../core/settings';
import { BlockView, pictures } from './blocks';
import { Icon } from './Icon';
import { firstPage, firstWord, screenOf, useMarks, usePageNumbers, useRoom, type Numbers } from './pages';
import { Turn, copyPage, type PageShape } from './turn';
import { typing } from './keys';
import { t } from '../text';

interface Props {
  id: string; content: BookContent; words: FlatWords; lang?: string; start: number; jump: number; settings: Settings;
  /** How much of the book is read, 0 to 1. */
  done: number;
  notes: Note[];
  found: Match | null;
  move(word: number, finished?: boolean): void;
  /** Reports the number of words on a page that was turned forward. */
  turned(words: number): void;
  /** Reports the words on the open pages. */
  shown(from: number, to: number): void;
  numbered(numbers: Numbers): void;
  zoom(src: string): void;
}
type Target = { section: number; to: 'start' | 'end' | number };
const TOP = 46, BOTTOM = 56;

/** Which paragraphs open a chapter: those get no indent, and a large first letter. */
function openings(section: Section, content: BookContent): Map<number, string> {
  const marks = new Set(content.toc.map((t) => t.word));
  const out = new Map<number, string>();
  let at = section.start, head = -1;
  section.blocks.forEach((b, i) => {
    const from = at;
    at += countWords(b.t);
    if (b.k === 'h1' || b.k === 'h2' || b.k === 'h3') { if (head < 0) head = from; if (i === 0) out.set(i, 'top'); return; }
    if (b.k === 'hr' || b.k === 'img') return;
    const open = head >= 0 || marks.has(from);
    if (b.k === 'p' && open) {
      let chapter = false;
      for (let w = head < 0 ? from : head; w <= from && !chapter; w++) chapter = marks.has(w);
      const cap = chapter && !content.pageStarts && b.t.length >= 120 && !b.t.slice(0, 120).includes('\n') && /^["'“”‘’«„]{0,2}\p{L}/u.test(b.t);
      out.set(i, cap ? 'first cap' : 'first');
    }
    head = -1;
  });
  return out;
}

const flowStyle = (s: Settings, g: PageShape & { lh: number }) => ({
  fontFamily: fontFamily(s.pageFont), fontSize: s.pageSize, lineHeight: `${g.lh}px`, columnWidth: g.cw, columnGap: 2 * g.pad, height: g.ch, '--page-h': `${g.ch}px`,
} as React.CSSProperties);

/** Lays out one section out of sight and reports the first word of each of its pages. */
function Probe({ id, section, index, content, style, step, cols, report }: {
  id: string; section: Section; index: number; content: BookContent; style: React.CSSProperties; step: number; cols: number; report(index: number, starts: number[]): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [set, setSet] = useState(false);
  useEffect(() => {
    let gone = false;
    void pictures(id, section.blocks.flatMap((b) => (b.src ? [b.src] : []))).then(() => { if (!gone) setSet(true); });
    return () => { gone = true; };
  }, [id, section]);
  const blocks = useMemo(() => set && sectionBlocks(section, content, id), [set, section, content, id]);
  useEffect(() => {
    const box = ref.current;
    if (!set || !box) return;
    let gone = false;
    void box.scrollWidth; // Lays out the text, which asks for fonts that are missing.
    void document.fonts.ready.then(() => {
      if (gone) return;
      const count = Math.max(1, Math.ceil((box.scrollWidth - 1) / step)) * cols;
      const starts: number[] = [];
      let last = section.start;
      for (let p = 0; p < count; p++) { last = p ? firstWord(box, p, step / cols) ?? section.start + section.words : last; starts.push(last); }
      report(index, starts);
    });
    return () => { gone = true; };
  }, [set]);
  return <div className="probe" aria-hidden="true"><div className="flow" ref={ref} style={{ ...style, width: step }}>{blocks}</div></div>;
}

function sectionBlocks(section: Section, content: BookContent, id: string, here?: [number, number], ready?: () => void) {
  const open = openings(section, content);
  let at = section.start;
  return section.blocks.map((b, i) => {
    const s = at;
    at += countWords(b.t);
    return <BlockView key={`${section.start}-${i}`} block={b} start={s} id={id} ready={ready} cls={open.get(i)}
      {...(here && here[0] < at && here[1] > s ? { from: here[0], to: here[1] } : {})} />;
  });
}

/** The reading view as an open book. A section is laid out in columns, and two of them show at a time. */
export function BookMode(p: Props) {
  const { id, content, words, lang, start, jump, settings, done, notes, found, move, turned, shown, numbered, zoom } = p;
  const find = (word: number): Target => ({ section: word === 0 ? 0 : sectionAt(content, word), to: word });
  const [target, setTarget] = useState<Target>(() => find(start));
  const [view, setView] = useState({ spread: 0, spreads: 1 });
  const [layout, setLayout] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const room = useRoom(area);
  const section = content.sections[target.section];
  const { spread, spreads } = view;

  const fs = settings.pageSize;
  const g = useMemo(() => {
    const cols = settings.columns === 'auto' && room.w >= 860 ? 2 : 1, pad = room.w < 520 ? 30 : 56;
    const pw = Math.floor(Math.min(fs * 33 + 2 * pad, (room.w - 72) / cols)), ph = Math.max(300, room.h - 52);
    const lh = Math.round(fs * settings.lineHeight), ch = Math.floor((ph - TOP - BOTTOM) / lh) * lh;
    return { cols, pad, pw, ph, lh, ch, cw: pw - 2 * pad, top: TOP };
  }, [room, fs, settings.lineHeight, settings.columns]);
  const step = g.pw * g.cols;
  const style = flowStyle(settings, g);

  // Turn the target into a pair of pages each time the layout changes.
  useLayoutEffect(() => {
    const box = flow.current;
    if (!room.w || !box) return;
    const count = Math.max(1, Math.ceil((box.scrollWidth - 1) / step));
    let s = 0;
    if (target.to === 'end') s = count - 1;
    else if (typeof target.to === 'number' && target.to > section.start) {
      const el = box.querySelector(`[data-w="${target.to}"]`);
      if (el) s = screenOf(box, el, step);
    }
    setView({ spread: Math.min(Math.max(0, s), count - 1), spreads: count });
  }, [target, g, settings.pageFont, layout, section]);
  // Web fonts change the layout when they arrive.
  useEffect(() => { void document.fonts.ready.then(() => setLayout((n) => n + 1)); }, [settings.pageFont]);

  // Page numbers.
  const busy = useRef(false);
  const key = [id, g.cw, g.ch, g.cols, fs, g.lh, settings.pageFont].join('|');
  const { numbers, probe, report } = usePageNumbers(key, content, room.w > 0 && !content.pageStarts, busy);
  useEffect(() => numbered(numbers), [key, numbers.length, numbers]);
  const number = (column: number): string => {
    if (content.pageStarts) return '';
    const first = firstPage(numbers, target.section);
    return first === null ? '' : String(first + column);
  };

  // The state after the last render, for handlers that act between renders.
  const now = useRef({ target, view, section, g, step, number });
  now.current = { target, view, section, g, step, number };
  const wordOn = (s: number) => firstWord(flow.current!, s, now.current.step);
  const kept = useMemo(() => notes.filter((n) => n.kind === 'sentence').map((n): [number, number] => [n.from, n.to]), [notes]);

  const range = useRef<[number, number]>([0, 0]);
  const [ribbon, setRibbon] = useState(false);
  useLayoutEffect(() => {
    if (!flow.current) return;
    const end = section.start + section.words;
    range.current = [spread === 0 ? section.start : wordOn(spread) ?? end, spread + 1 >= spreads ? end : wordOn(spread + 1) ?? end];
    shown(...range.current);
  }, [view, section, g, layout, settings.pageFont]);
  useLayoutEffect(() => {
    setRibbon(notes.some((n) => n.kind === 'bookmark' && n.from >= range.current[0] && n.from < range.current[1]));
  }, [notes, view, section, g, layout]);

  // Turning pages.
  const sheet = useRef<{ turn: Turn; commit(): void; to: 0 | 1 } | null>(null);
  const still = () => settings.pageTurn === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Ends a running turn at once, where it was going. */
  const land = () => {
    const s = sheet.current;
    if (!s) return;
    sheet.current = null;
    busy.current = false;
    if (s.to === (s.turn.by > 0 ? 1 : 0)) s.commit();
    else flushSync(() => undo.current?.());
    s.turn.remove();
  };
  const undo = useRef<(() => void) | null>(null);
  /** The target one pair of pages on or back, or null at either end of the book. */
  const beyond = (by: 1 | -1): Target | null => {
    const { target: t, view: v, section: sec } = now.current;
    const next = v.spread + by;
    if (next >= 0 && next < v.spreads) return { section: t.section, to: next === 0 ? 'start' : wordOn(next) ?? sec.start };
    if (by > 0) return t.section < content.sections.length - 1 ? { section: t.section + 1, to: 'start' } : null;
    return t.section > 0 ? { section: t.section - 1, to: 'end' } : null;
  };
  const copy = (column: number) => {
    const { view: v, g: shape, number: no } = now.current;
    const c = v.spread * shape.cols + column;
    return copyPage(flow.current!, c, shape, shape.cols === 2 && column === 0 ? 'left' : 'right', no(c), kept, stage.current!);
  };
  /** Shows the target under a sheet that still covers it, and returns what makes it final. */
  const lift = (by: 1 | -1, to: Target, place?: number) => {
    const before = { target: now.current.target, from: range.current[0] };
    const two = now.current.g.cols === 2;
    const old = { left: copy(0), right: two ? copy(1) : null };
    flushSync(() => setTarget(to));
    undo.current = () => setTarget(before.target);
    const commit = () => arrive(by, before.from, place);
    // Move the place first, so the copies show the same marked sentence.
    return { commit, pages: () => by > 0
      ? { front: old.right ?? old.left, back: two ? copy(0) : null, still: two ? old.left : null }
      : { front: two ? copy(1) : copy(0), back: two ? old.left : null, still: old.right ?? old.left } };
  };
  const arrive = (by: 1 | -1, from: number, place?: number) => {
    const { target: t, section: sec } = now.current;
    const word = place ?? range.current[0];
    if (by > 0) turned(Math.max(0, range.current[0] - from));
    // Keep the word as the anchor, so a resize stays on this page.
    if (t.to === 'end' || t.to === 'start') setTarget({ section: t.section, to: Math.max(sec.start, word) });
    move(Math.min(word, Math.max(0, content.words - 1)), false);
  };
  const turn = (by: 1 | -1, to?: Target, place?: number) => {
    land();
    const goal = to ?? beyond(by);
    if (!goal) {
      // The last page counts as finished when it is turned.
      if (by > 0) { turned(range.current[1] - range.current[0]); move(Math.max(0, content.words - 1), true); }
      return;
    }
    if (still()) {
      const from = range.current[0];
      flushSync(() => setTarget(goal));
      arrive(by, from, place);
      return;
    }
    const l = lift(by, goal, place);
    flushSync(l.commit);
    const t = new Turn(stage.current!, now.current.g, by, l.pages());
    busy.current = true;
    sheet.current = { turn: t, commit: () => undefined, to: by > 0 ? 1 : 0 };
    t.run(by > 0 ? 1 : 0, land);
  };
  const live = useRef({ turn, land });
  live.current = { turn, land };
  useEffect(() => () => { sheet.current?.turn.remove(); sheet.current = null; }, []);
  useLayoutEffect(() => { live.current.land(); }, [g]);

  // Jumps from outside. A search match one turn away is turned to.
  const seen = useRef(jump);
  useEffect(() => {
    if (jump === seen.current) return;
    seen.current = jump;
    land();
    const to = find(start);
    const el = found?.word === start && to.section === target.section ? flow.current?.querySelector(`[data-w="${start}"]`) : null;
    const by = el ? screenOf(flow.current!, el, step) - spread : 0;
    if (by === 1 || by === -1) queueMicrotask(() => live.current.turn(by, to, start)); else setTarget(to);
  }, [jump]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); live.current.turn(1); }
      else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key) || e.key === ' ') { e.preventDefault(); live.current.turn(-1); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const wheel = useRef(0);

  // Dragging the outer edge of a page moves the sheet with the pointer.
  const grab = (by: 1 | -1) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    land();
    const from = e.clientX, far = (ev: PointerEvent) => (from - ev.clientX) * by, width = g.pw * g.cols;
    let held: { turn: Turn; commit(): void } | null = null;
    const drag = (ev: PointerEvent) => {
      if (!held) {
        const to = far(ev) < 6 || still() ? null : beyond(by);
        if (!to) return;
        const l = lift(by, to);
        held = { turn: new Turn(stage.current!, now.current.g, by, l.pages()), commit: l.commit };
        sheet.current = { ...held, to: by > 0 ? 0 : 1 };
        busy.current = true;
      }
      const k = Math.max(0, Math.min(1, far(ev) / width));
      held.turn.paint(by > 0 ? k : 1 - k);
    };
    const drop = (ev: PointerEvent) => {
      removeEventListener('pointermove', drag);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      if (!held) { if (ev.type === 'pointerup') live.current.turn(by); return; }
      if (sheet.current?.turn !== held.turn) return;
      const k = by > 0 ? held.turn.t : 1 - held.turn.t;
      sheet.current.to = (ev.type === 'pointerup' && k > 0.2) === by > 0 ? 1 : 0;
      held.turn.run(sheet.current.to, land);
    };
    addEventListener('pointermove', drag);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  };

  useMarks('saved', flow, section, kept.map(([a, b]) => ({ first: a, last: b - 1 })));
  useMarks('found', flow, section, found ? [{ first: found.word, last: found.last, from: found.from, to: found.to }] : []);

  // The sentence at the current place is highlighted.
  const from = content.words ? sentenceStart(words, start) : 0;
  const after = content.words ? nextSentence(words, start) : 0;
  const to = after > start ? after : start + 1;
  const ready = useRef(() => setLayout((n) => n + 1)).current;
  const blocks = useMemo(() => sectionBlocks(section, content, id, [from, to], ready), [section, content, id, from, to]);

  const first = target.section === 0 && spread === 0;
  const atEnd = target.section === content.sections.length - 1 && spread >= spreads - 1;
  const two = g.cols === 2, width = g.pw * g.cols;
  const edge = (part: number) => 4 + 18 * part;
  return (
    <main className="pages" onWheel={(e) => {
      if (Math.abs(e.deltaY) < 15 || e.timeStamp - wheel.current < 250) return;
      wheel.current = e.timeStamp;
      turn(e.deltaY > 0 ? 1 : -1);
    }}>
      <button className="edge" aria-label={t.previousPage} disabled={first} onClick={() => turn(-1)}><Icon name="back" size={22} /></button>
      <div className="area" ref={area}>
        {room.w > 0 && (
          <div className="book" data-two={two} style={{ width, height: g.ph, '--pw': `${g.pw}px`, '--pad': `${g.pad}px`,
            '--left': `${two ? edge(done) : 0}px`, '--right': `${edge(1 - done)}px` } as React.CSSProperties}
          onClick={(e) => {
            const img = (e.target as Element).closest<HTMLImageElement>('.flow img');
            if (img) { zoom(img.src); return; }
            const w = (e.target as Element).closest<HTMLElement>('[data-w]');
            if (!w || getSelection()?.toString()) return;
            const word = Number(w.dataset.w);
            setTarget({ section: target.section, to: word });
            move(word, false);
          }}>
            <i className="board" /><i className="stacks" /><i className="paper" />
            <div className="window" style={{ left: g.pad, top: TOP, width: width - 2 * g.pad, height: g.ch }}>
              <div className="flow" ref={flow} lang={lang} data-testid="flow" style={{ ...style, transform: `translateX(${-spread * step}px)` }}>{blocks}</div>
            </div>
            {two && <span className="folio-no left">{number(spread * 2)}</span>}
            <span className="folio-no right" style={{ left: two ? g.pw : 0 }}>{number(spread * g.cols + g.cols - 1)}</span>
            {two && <i className="shade left" />}
            <i className="shade right" style={{ left: two ? g.pw : 0 }} />
            <div className="turning" ref={stage} aria-hidden="true" />
            {ribbon && <svg className="ribbon" aria-hidden="true" viewBox="0 0 22 120"><path d="M0 0H22V120L11 108L0 120Z" /></svg>}
            {!first && <i className="grab left" onPointerDown={grab(-1)} />}
            <i className="grab right" onPointerDown={grab(1)} />
          </div>
        )}
      </div>
      <button className="edge" aria-label={atEnd ? t.markFinished : t.nextPage} onClick={() => turn(1)}><Icon name="next" size={22} /></button>
      {probe !== null && <Probe key={`${key}|${probe}`} id={id} section={content.sections[probe]} index={probe} content={content} style={style} step={step} cols={g.cols} report={report} />}
    </main>
  );
}
