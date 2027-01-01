import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, type BookContent, type FlatWords } from '../core/model';
import { MAX_WPM, MIN_WPM, Pace, WPM_STEP, chunkBefore, chunkEnd, nextSentence, previousSentence, sentenceStart, splitAtFocus } from '../core/rsvp';
import { pageOf } from '../core/pdf-text';
import { WORD_AREA, fontFamily, type Settings } from '../core/settings';
import type { SetSettings } from './App';
import { BlockView } from './blocks';
import { Icon } from './Icon';
import { typing } from './keys';
import { sentenceEffort } from '../core/effort';
import { onGas, padState } from './pad';
import { gasPace } from '../core/pad';
import { SidePage } from './SidePage';

interface Props {
  id: string; content: BookContent; words: FlatWords; lang?: string; start: number; jump: number; settings: Settings; change: SetSettings;
  /** Called when the reader pauses. */
  land(): void;
  /** Start slowly, after reading on the page. */
  gentle: boolean;
  progress: ReactNode; playing: boolean; setPlaying(p: boolean): void; move(word: number, finished?: boolean): void;
  /** Reports words that were shown and for how long. */
  read(words: number, ms: number): void;
}

/** First groups after pressing play last longer, so the eye can settle. */
const RAMP = [2, 1.7, 1.45, 1.3, 1.15];
/** A longer start after reading on the page, over about a sentence. */
const GENTLE = Array.from({ length: 16 }, (_, i) => 1 + (1 - i / 16) ** 1.5);

/** Word size of the design for 1, 2 and 3 words, before the reader's own scale. */
const sizeOf = (chunk: number, scale: number) => `calc(var(--word-size-${chunk}) * ${scale})`;

function Stage({ group, at, x, settings, lang }: { group: string[]; at: number; x: number; settings: Settings; lang?: string }) {
  const word = useRef<HTMLDivElement>(null);
  const [a, b, c] = splitAtFocus(group);
  const letter = settings.highlight === 'letter';
  // Keep the focus letter on the chosen point, and shrink text that is too wide.
  useLayoutEffect(() => {
    const el = word.current!;
    const fit = () => {
      el.style.fontSize = '';
      el.style.marginLeft = '';
      const width = () => [...el.children].map((x) => x.getBoundingClientRect().width);
      const room = el.parentElement!.clientWidth;
      if (!letter) {
        const scale = room / el.getBoundingClientRect().width;
        if (scale < 1) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * scale)}px`;
        return;
      }
      let [l, m, r] = width();
      const scale = Math.min((room * x) / (l + m / 2), (room * (1 - x)) / (r + m / 2));
      if (scale < 1) { el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * scale)}px`; [l, m, r] = width(); }
      el.style.marginLeft = `${room * x - l - m / 2}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el.parentElement!);
    document.fonts.addEventListener('loadingdone', fit);
    return () => { document.fonts.removeEventListener('loadingdone', fit); watch.disconnect(); };
  }, [a, b, c, x, letter, settings.chunk, settings.fastScale, settings.fastFont]);
  return (
    <div className="stage" data-letter={letter}>
      <div className="word" ref={word} lang={lang} style={{ fontFamily: fontFamily(settings.fastFont), '--size': sizeOf(settings.chunk, settings.fastScale) } as React.CSSProperties} data-testid="word">
        {letter ? <><span>{a}</span><b>{b}</b><span>{c}</span></>
          : group.map((w, i) => <span key={i} data-tone={(at + i) % 3}>{i ? ' ' : ''}{w}</span>)}
      </div>
    </div>
  );
}

/** Paragraphs kept around the place, and added at a time while scrolling. */
const BEFORE = 8, AFTER = 16, MORE = 12, MOST = 90;

/**
 * The text around the current words. It scrolls through the whole book, but
 * only the paragraphs near the visible part exist at any time.
 */
function Context({ content, from, to, lang, playing, pick, style }: {
  content: BookContent; from: number; to: number; lang?: string; playing: boolean; pick(word: number): void; style: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const all = useMemo(() => content.sections.flatMap((s) => {
    let at = s.start;
    return s.blocks.map((block) => { const start = at; const n = countWords(block.t); at += n; return { block, start, n }; }).filter((x) => x.n);
  }), [content]);
  const here = useMemo(() => {
    let lo = 0, hi = all.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (all[mid].start <= from) lo = mid; else hi = mid - 1; }
    return lo;
  }, [all, from]);
  const around = (): [number, number] => [Math.max(0, here - BEFORE), Math.min(all.length, here + AFTER)];
  const [span, setSpan] = useState(around);
  // New paragraphs are only put around the place when it gets near the end of what is there.
  const near = (here < span[0] + 2 && span[0] > 0) || (here > span[1] - 5 && span[1] < all.length) || here < span[0] || here >= span[1];
  const [a, b] = near ? around() : span;
  if (near) setSpan([a, b]);

  // Keep what is visible in place when paragraphs are added or taken away above it.
  const hold = useRef<{ el: Element; top: number } | null>(null);
  const grow = () => {
    const box = ref.current!;
    const up = box.scrollTop < box.clientHeight && a > 0, down = box.scrollHeight - box.scrollTop - box.clientHeight < box.clientHeight && b < all.length;
    if (!up && !down) return;
    const top = box.getBoundingClientRect().top;
    const el = [...box.children].find((c) => c.getBoundingClientRect().bottom > top);
    if (el) hold.current = { el, top: el.getBoundingClientRect().top };
    setSpan(([x, y]) => {
      if (up) { const n = Math.max(0, x - MORE); return [n, Math.min(y, n + MOST)]; }
      const n = Math.min(all.length, y + MORE); return [Math.max(x, n - MOST), n];
    });
  };
  const last = useRef({ from: -1, a: -1 });
  /** The scroll position that puts the current word a third from the top. */
  const target = (box: HTMLElement) => {
    const word = box.querySelector('.here');
    return word ? box.scrollTop + word.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.35 : box.scrollTop;
  };
  useEffect(() => {
    // Lines break elsewhere when the window changes size.
    const box = ref.current!;
    const o = new ResizeObserver(() => { box.scrollTop = target(box); });
    o.observe(box);
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = ref.current!;
    if (last.current.from !== from) {
      const jumped = last.current.a !== a;
      last.current = { from, a };
      hold.current = null;
      const top = target(box);
      // Glide to the next line while playing, unless paragraphs were swapped or it is far.
      const glide = playing && !jumped && Math.abs(top - box.scrollTop) < 120 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (Math.abs(top - box.scrollTop) > 2) box.scrollTo({ top, behavior: glide ? 'smooth' : 'instant' });
    } else if (hold.current) {
      const { el, top } = hold.current;
      hold.current = null;
      if (el.isConnected) box.scrollTop += el.getBoundingClientRect().top - top;
    }
  }, [from, a, b]);

  return (
    <div className="context" ref={ref} lang={lang} style={{ ...style, overflowY: playing ? 'hidden' : 'auto' }} onScroll={() => { if (!playing) grow(); }} onClick={(e) => {
      const w = (e.target as Element).closest<HTMLElement>('[data-w]');
      if (!w && playing) return;
      e.stopPropagation();
      if (w) pick(Number(w.dataset.w));
    }}>
      {all.slice(a, b).map((x) => <BlockView key={x.start} block={x.block} start={x.start} {...(from < x.start + x.n && to > x.start ? { from, to } : {})} />)}
    </div>
  );
}

/** A button that repeats while it is held down. */
function Hold({ label, title, act, children }: { label: string; title: string; act(): void; children: ReactNode }) {
  const timer = useRef(0);
  const live = useRef(act);
  live.current = act;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return <button className="icon" aria-label={label} title={title} onPointerDown={(e) => {
    if (e.button !== 0) return;
    const again = () => { live.current(); timer.current = window.setTimeout(again, 140); };
    live.current();
    timer.current = window.setTimeout(again, 400);
  }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onClick={(e) => { if (e.detail === 0) act(); }}>{children}</button>;
}

/** Words on a page of a printed book, for books without pages of their own. */
const PAGE_WORDS = 250;

export function FastMode({ id, content, words, lang, start, jump, settings, change, progress, playing, setPlaying, move, read, land, gentle }: Props) {
  const last = words.text.length - 1;
  const [at, setAt] = useState(Math.min(start, last));
  const atRef = useRef(at);
  const size = settings.chunk;
  const end = chunkEnd(words, at, size);
  const effort = useMemo(() => (settings.smartPace ? sentenceEffort(words) : undefined), [words, settings.smartPace]);
  const pace = useMemo(() => new Pace(words, settings.pauses, effort), [words, settings.pauses, effort]);
  /** Play, or pause by the reader's own hand. */
  const toggle = () => { if (playing) { setPlaying(false); if (!padState()?.gas) land(); } else setPlaying(true); };
  const soft = useRef(gentle);

  const go = (word: number) => {
    const w = Math.max(0, Math.min(word, last));
    atRef.current = w;
    setAt(w);
    move(w);
  };
  useEffect(() => { const w = Math.min(start, last); atRef.current = w; setAt(w); }, [jump]);

  /** The speed of a held trigger, or 0. */
  const [fromPad, setPace] = useState(0);
  const live = useRef({ settings, pace, move, read });
  live.current = { settings, pace, move, read };
  useEffect(() => {
    if (!playing) return;
    if (atRef.current >= last) { atRef.current = 0; setAt(0); }
    let timer: ReturnType<typeof setTimeout>;
    let shown = 0;
    // Each deadline follows from the one before, so late timers do not add up.
    let due = performance.now();
    const step = () => {
      const { settings: s, pace: p, move: m } = live.current;
      const from = atRef.current;
      const to = chunkEnd(words, from, s.chunk);
      const gas = padState()?.gas ?? 0;
      const wpm = gas ? gasPace(gas, s.wpm) : s.wpm;
      setPace(gas ? wpm : 0);
      due += p.duration(from, to, wpm) * (gas ? 1 : (soft.current ? GENTLE : s.ramp ? RAMP : [])[shown] ?? 1);
      shown++;
      const began = performance.now();
      timer = setTimeout(() => {
        live.current.read(to - from, performance.now() - began);
        if (to > last) { m(last, true); atRef.current = last; setAt(last); setPlaying(false); return; }
        atRef.current = to;
        setAt(to);
        m(to);
        due = Math.max(due, performance.now() - 30);
        step();
      }, Math.max(0, due - performance.now()));
    };
    step();
    const hidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', hidden);
    // The screen stays on while words play without a touch of the mouse.
    let awake: WakeLockSentinel | undefined, over = false;
    navigator.wakeLock?.request('screen').then((l) => { if (over) void l.release(); else awake = l; }, () => undefined);
    return () => { soft.current = false; clearTimeout(timer); over = true; void awake?.release(); document.removeEventListener('visibilitychange', hidden); };
  }, [playing, words, last, setPlaying]);

  // Holding the trigger of a controller reads, and letting go stops.
  const pedal = useRef(playing && (padState()?.gas ?? 0) > 0);
  const gas = useRef<(held: boolean) => void>(() => undefined);
  gas.current = (held) => {
    if (held) { if (!playing) { pedal.current = true; setPlaying(true); } } else { setPace(0); if (pedal.current) setPlaying(false); pedal.current = false; }
  };
  useEffect(() => onGas((held) => gas.current(held)), []);

  // Going word by word, at the reader's own pace.
  const stepped = useRef(0);
  const nudge = (by: 1 | -1) => {
    if (playing) setPlaying(false);
    const from = atRef.current;
    if (by < 0) {
      let to = chunkBefore(words, from, size);
      while (to > 0 && !words.text.slice(to, chunkEnd(words, to, size)).some(Boolean)) to = chunkBefore(words, to, size);
      go(to);
      return;
    }
    let to = chunkEnd(words, from, size);
    while (to < last && !words.text.slice(to, chunkEnd(words, to, size)).some(Boolean)) to = chunkEnd(words, to, size);
    const now = performance.now(), ms = now - stepped.current;
    stepped.current = now;
    // Counts as reading unless the words flew by or the reader was away.
    if (!playing && ms / (to - from) > 50 && ms < 10_000) read(to - from, ms);
    if (to > last) { move(last, true); return; }
    go(to);
  };
  const turnPage = (by: 1 | -1) => {
    const from = atRef.current, starts = content.pageStarts;
    if (starts) { const n = pageOf(content, from) + by; go(n < 0 ? 0 : starts[n] ?? last); return; }
    const to = from + by * PAGE_WORDS;
    go(to <= 0 ? 0 : to >= last ? last : sentenceStart(words, to));
  };

  const speed = (by: number) => change({ wpm: Math.max(MIN_WPM, Math.min(MAX_WPM, settings.wpm + by)) });
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if (typing(e)) return;
    const act: Record<string, () => void> = {
      ' ': toggle, ArrowLeft: () => go(previousSentence(words, atRef.current)), ArrowRight: () => go(nextSentence(words, atRef.current)),
      ArrowUp: () => speed(WPM_STEP), ArrowDown: () => speed(-WPM_STEP),
      PageUp: () => turnPage(-1), PageDown: () => turnPage(1), a: () => nudge(-1), d: () => nudge(1), ',': () => nudge(-1), '.': () => nudge(1),
      1: () => change({ chunk: 1 }), 2: () => change({ chunk: 2 }), 3: () => change({ chunk: 3 }),
    };
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!act[key]) return;
    // Space on a focused button would press that button as well.
    e.preventDefault();
    if (e.key === ' ' && e.repeat) return;
    act[key]();
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e);
    const up = (e: KeyboardEvent) => { if (e.key === ' ' && (e.target as Element).matches('.reader button')) e.preventDefault(); };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); };
  }, []);

  const text = (from: number, to: number) => words.text.slice(Math.max(0, from), to).filter(Boolean).join(' ');

  // Where the word is: as set, or under the pointer while it is dragged.
  const space = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ h: 0, stack: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  useLayoutEffect(() => {
    const read = () => setRoom({ h: space.current!.clientHeight, stack: stack.current!.offsetHeight });
    read();
    const o = new ResizeObserver(read);
    o.observe(space.current!);
    o.observe(stack.current!);
    return () => o.disconnect();
  }, []);
  const { x, y } = drag ?? { x: settings.wordX, y: settings.wordY };
  const top = Math.max(0, Math.min(room.h - room.stack, room.h * y - room.stack / 2));
  const side = Math.min(x, 1 - x);
  const grab = (e: React.PointerEvent) => {
    dragged.current = false;
    if (e.button !== 0) return;
    const box = space.current!.getBoundingClientRect();
    const from = { px: e.clientX, py: e.clientY, x: settings.wordX, y: (top + room.stack / 2) / box.height };
    let last: { x: number; y: number } | null = null;
    const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
    const moveTo = (ev: PointerEvent) => {
      const dx = ev.clientX - from.px, dy = ev.clientY - from.py;
      if (!last && Math.hypot(dx, dy) < 6) return;
      dragged.current = true;
      const nx = clamp(from.x + dx / box.width, WORD_AREA.x);
      last = { x: Math.abs(nx - 0.5) < 0.02 ? 0.5 : nx, y: clamp(from.y + dy / box.height, WORD_AREA.y) };
      setDrag(last);
    };
    const end = () => {
      removeEventListener('pointermove', moveTo);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      if (last) change({ wordX: last.x, wordY: last.y });
      setDrag(null);
    };
    addEventListener('pointermove', moveTo);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  // The paragraph goes where there is more room, in place of one ghost line.
  const showContext = (!playing || settings.keepText) && !settings.showPage && !drag;
  // The wheel sets the speed while playing, and steps through the words while paused.
  const wheel = useRef(0);
  const scroll = (e: React.WheelEvent) => {
    if (e.ctrlKey || (!playing && (e.target as Element).closest('.context, .beside'))) return;
    wheel.current = Math.sign(wheel.current) === Math.sign(e.deltaY) ? wheel.current + e.deltaY : e.deltaY;
    if (Math.abs(wheel.current) < 50) return;
    const down = wheel.current > 0;
    wheel.current = 0;
    if (playing) speed(down ? -WPM_STEP : WPM_STEP); else nudge(down ? 1 : -1);
  };
  const below = room.h - top - room.stack >= top;

  return (
    <main className="fast">
      <div className="split" data-page={settings.showPage} onWheel={scroll}>
        <div className="space" ref={space} data-dragging={!!drag} onClick={() => { if (!dragged.current) toggle(); dragged.current = false; }}
          style={{ '--top': `${top}px`, '--left': `${(x - side) * 100}%`, '--right': `${(1 - x - side) * 100}%` } as React.CSSProperties}>
          <div className="stack" ref={stack} onPointerDown={grab} data-testid="stack">
            <div className="ghost" lang={lang}>{(!showContext || below) && text(at - size, at)}</div>
            <Stage group={words.text.slice(at, end).filter(Boolean)} at={at} x={x} settings={settings} lang={lang} />
            <div className="ghost" lang={lang}>{(!showContext || !below) && text(end, chunkEnd(words, end, size))}</div>
          </div>
          {showContext && room.h > 0 && <Context content={content} from={at} to={end} lang={lang} playing={playing} pick={go}
            style={below ? { top: top + room.stack - 30, bottom: 0 } : { top: 0, height: top + 30 }} />}
        </div>
        {settings.showPage && <SidePage id={id} content={content} lang={lang} start={at} end={end} settings={settings} pick={go} />}
      </div>
      <div className="controls">
        {progress}
        <div className="buttons">
          <div className="row chunk" role="group" aria-label="Words at once">
            {([1, 2, 3] as const).map((n) => <button key={n} className="btn" aria-pressed={size === n} title={`Press ${n}`} onClick={() => change({ chunk: n })}>{n}<span>{n === 1 ? 'word' : 'words'}</span></button>)}
          </div>
          <div className="row transport">
            <button className="icon" aria-label="Back one page" title="Back one page (Page Up)" onClick={() => turnPage(-1)}><Icon name="pageBack" size={22} /></button>
            <button className="icon" aria-label="Back one sentence" title="Back one sentence (Left)" onClick={() => go(previousSentence(words, atRef.current))}><Icon name="back" size={22} /></button>
            <Hold label="Back one step" title={`Back ${size === 1 ? 'one word' : `${size} words`} (A). Hold to keep going.`} act={() => nudge(-1)}><Icon name="stepBack" size={22} /></Hold>
            <button className="play" aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)" onClick={toggle}><Icon name={playing ? 'pause' : 'play'} size={24} /></button>
            <Hold label="Forward one step" title={`Forward ${size === 1 ? 'one word' : `${size} words`} (D). Hold to keep going.`} act={() => nudge(1)}><Icon name="stepNext" size={22} /></Hold>
            <button className="icon" aria-label="Forward one sentence" title="Forward one sentence (Right)" onClick={() => go(nextSentence(words, atRef.current))}><Icon name="next" size={22} /></button>
            <button className="icon" aria-label="Forward one page" title="Forward one page (Page Down)" onClick={() => turnPage(1)}><Icon name="pageNext" size={22} /></button>
          </div>
          <div className="row stepper" role="group" aria-label="Speed">
            <button className="round" aria-label="Slower" title="Slower (Down)" onClick={() => speed(-WPM_STEP)}><Icon name="minus" size={18} /></button>
            <output><strong>{fromPad || settings.wpm}</strong>words a minute</output>
            <button className="round" aria-label="Faster" title="Faster (Up)" onClick={() => speed(WPM_STEP)}><Icon name="plus" size={18} /></button>
          </div>
        </div>
      </div>
    </main>
  );
}
