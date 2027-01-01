import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, sectionAt, type BookContent, type FlatWords } from '../core/model';
import { MAX_WPM, MIN_WPM, Pace, WPM_STEP, chunkEnd, nextSentence, previousSentence, splitAtFocus } from '../core/rsvp';
import { WORD_AREA, type Settings } from '../core/settings';
import type { SetSettings } from './App';
import { BlockView } from './blocks';
import { Icon } from './Icon';
import { PageMode } from './PageMode';

interface Props {
  id: string; content: BookContent; words: FlatWords; lang?: string; start: number; jump: number; settings: Settings; change: SetSettings;
  progress: ReactNode; playing: boolean; setPlaying(p: boolean): void; move(word: number, finished?: boolean): void;
  /** Reports words that were shown and for how long. */
  read(words: number, ms: number): void;
}

/** First groups after pressing play last longer, so the eye can settle. */
const RAMP = [2, 1.7, 1.45, 1.3, 1.15];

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
  }, [a, b, c, x, letter, settings.chunk, settings.fastScale]);
  return (
    <div className="stage" data-letter={letter}>
      <div className="word" ref={word} lang={lang} style={{ '--size': sizeOf(settings.chunk, settings.fastScale) } as React.CSSProperties} data-testid="word">
        {letter ? <><span>{a}</span><b>{b}</b><span>{c}</span></>
          : group.map((w, i) => <span key={i} data-tone={(at + i) % 3}>{i ? ' ' : ''}{w}</span>)}
      </div>
    </div>
  );
}

/** The paragraphs around the current words, shown while paused. */
function Context({ content, from, to, lang, pick, style }: { content: BookContent; from: number; to: number; lang?: string; pick(word: number): void; style: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const blocks = useMemo(() => {
    const s = content.sections[sectionAt(content, from)];
    let at = s?.start ?? 0;
    const all = (s?.blocks ?? []).map((block) => { const start = at; const n = countWords(block.t); at += n; return { block, start, n }; }).filter((x) => x.n);
    const i = all.findIndex((x) => from < x.start + x.n);
    return all.slice(Math.max(0, i - 4), i + 6);
  }, [content, from]);
  useLayoutEffect(() => {
    const box = ref.current!, here = box.querySelector<HTMLElement>('.here');
    if (here) box.scrollTop += here.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.35;
  }, [blocks, from]);
  return (
    <div className="context" ref={ref} lang={lang} style={style} onClick={(e) => {
      e.stopPropagation();
      const w = (e.target as Element).closest<HTMLElement>('[data-w]');
      if (w) pick(Number(w.dataset.w));
    }}>
      {blocks.map((x) => <BlockView key={x.start} block={x.block} start={x.start} {...(from < x.start + x.n && to > x.start ? { from, to } : {})} />)}
    </div>
  );
}

export function FastMode({ id, content, words, lang, start, jump, settings, change, progress, playing, setPlaying, move, read }: Props) {
  const last = words.text.length - 1;
  const [at, setAt] = useState(Math.min(start, last));
  const atRef = useRef(at);
  const size = settings.chunk;
  const end = chunkEnd(words, at, size);
  const pace = useMemo(() => new Pace(words, settings.pauses), [words, settings.pauses]);

  const go = (word: number) => {
    const w = Math.max(0, Math.min(word, last));
    atRef.current = w;
    setAt(w);
    move(w);
  };
  useEffect(() => { const w = Math.min(start, last); atRef.current = w; setAt(w); }, [jump]);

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
      due += p.duration(from, to, s.wpm) * (s.ramp ? RAMP[shown] ?? 1 : 1);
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
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', hidden); };
  }, [playing, words, last, setPlaying]);

  const speed = (by: number) => change({ wpm: Math.max(MIN_WPM, Math.min(MAX_WPM, settings.wpm + by)) });
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if ((e.target as Element).matches('input:not([type=range]), select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const act: Record<string, () => void> = {
      ' ': () => setPlaying(!playing), ArrowLeft: () => go(previousSentence(words, atRef.current)), ArrowRight: () => go(nextSentence(words, atRef.current)),
      ArrowUp: () => speed(WPM_STEP), ArrowDown: () => speed(-WPM_STEP),
      1: () => change({ chunk: 1 }), 2: () => change({ chunk: 2 }), 3: () => change({ chunk: 3 }),
    };
    if (!act[e.key]) return;
    // Space on a focused button would press that button as well.
    e.preventDefault();
    if (e.key === ' ' && e.repeat) return;
    act[e.key]();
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
  const showContext = !playing && !settings.showPage && !drag;
  const below = room.h - top - room.stack >= top;

  return (
    <main className="fast">
      <div className="split" data-page={settings.showPage}>
        <div className="space" ref={space} data-dragging={!!drag} onClick={() => { if (!dragged.current) setPlaying(!playing); dragged.current = false; }}
          style={{ '--top': `${top}px`, '--left': `${(x - side) * 100}%`, '--right': `${(1 - x - side) * 100}%` } as React.CSSProperties}>
          <div className="stack" ref={stack} onPointerDown={grab} data-testid="stack">
            <div className="ghost" lang={lang}>{(!showContext || below) && text(at - size, at)}</div>
            <Stage group={words.text.slice(at, end).filter(Boolean)} at={at} x={x} settings={settings} lang={lang} />
            <div className="ghost" lang={lang}>{(!showContext || !below) && text(end, chunkEnd(words, end, size))}</div>
          </div>
          {showContext && room.h > 0 && <Context content={content} from={at} to={end} lang={lang} pick={go}
            style={below ? { top: top + room.stack - 30, bottom: 0 } : { top: 0, height: top + 30 }} />}
        </div>
        {settings.showPage && <PageMode id={id} content={content} words={words} lang={lang} start={at} jump={0} settings={settings} move={go} follow={end} />}
      </div>
      <div className="controls">
        {progress}
        <div className="buttons">
          <div className="row chunk" role="group" aria-label="Words at once">
            {([1, 2, 3] as const).map((n) => <button key={n} className="btn" aria-pressed={size === n} title={`Press ${n}`} onClick={() => change({ chunk: n })}>{n === 1 ? '1 word' : `${n} words`}</button>)}
          </div>
          <div className="row transport">
            <button className="icon" aria-label="Back one sentence" title="Back one sentence (Left)" onClick={() => go(previousSentence(words, atRef.current))}><Icon name="back" size={22} /></button>
            <button className="play" aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)" onClick={() => setPlaying(!playing)}><Icon name={playing ? 'pause' : 'play'} size={24} /></button>
            <button className="icon" aria-label="Forward one sentence" title="Forward one sentence (Right)" onClick={() => go(nextSentence(words, atRef.current))}><Icon name="next" size={22} /></button>
          </div>
          <div className="row stepper" role="group" aria-label="Speed">
            <button className="round" aria-label="Slower" title="Slower (Down)" onClick={() => speed(-WPM_STEP)}><Icon name="minus" size={18} /></button>
            <output><strong>{settings.wpm}</strong>words a minute</output>
            <button className="round" aria-label="Faster" title="Faster (Up)" onClick={() => speed(WPM_STEP)}><Icon name="plus" size={18} /></button>
          </div>
        </div>
      </div>
    </main>
  );
}
