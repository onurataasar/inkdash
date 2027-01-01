import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, sectionAt, type BookContent, type FlatWords } from '../core/model';
import { MAX_WPM, MIN_WPM, Pace, WPM_STEP, chunkEnd, nextSentence, previousSentence, splitAtFocus } from '../core/rsvp';
import type { Settings } from '../core/settings';
import type { SetSettings } from './App';
import { BlockView } from './blocks';
import { Icon } from './Icon';

interface Props {
  content: BookContent; words: FlatWords; lang?: string; start: number; jump: number; settings: Settings; change: SetSettings;
  playing: boolean; setPlaying(p: boolean): void; move(word: number, finished?: boolean): void;
}

/** First groups after pressing play last longer, so the eye can settle. */
const RAMP = [2, 1.7, 1.45, 1.3, 1.15];

function Stage({ group, settings, lang }: { group: string[]; settings: Settings; lang?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const [a, b, c] = splitAtFocus(group);
  // Shrink a group that does not fit beside the fixed focus point.
  useLayoutEffect(() => {
    const el = word.current!, parent = box.current!;
    const fit = () => {
      el.style.fontSize = '';
      const width = () => [...el.children].map((x) => x.getBoundingClientRect().width);
      let [l, m, r] = width();
      const w = parent.clientWidth - 48;
      const scale = Math.min(1, (w * 0.42) / (l + m / 2), (w * 0.58) / (r + m / 2));
      if (scale < 1) { el.style.fontSize = `${Math.floor(settings.fastSize * scale)}px`; [l, m, r] = width(); }
      // Put the middle of the focus letter on the ticks.
      el.style.marginLeft = `calc(42% - ${l + m / 2}px)`;
    };
    fit();
    addEventListener('resize', fit);
    document.fonts.addEventListener('loadingdone', fit);
    return () => { document.fonts.removeEventListener('loadingdone', fit); removeEventListener('resize', fit); };
  }, [a, b, c, settings.fastSize, settings.fastFont]);
  return (
    <div className="stage" ref={box}>
      <i className="tick" /><i className="tick low" />
      <div className="word" data-font={settings.fastFont} data-all={settings.highlight === 'all'} ref={word} lang={lang} style={{ '--size': `${settings.fastSize}px` } as React.CSSProperties} data-testid="word">
        <span>{a}</span><b>{b}</b><span>{c}</span>
      </div>
    </div>
  );
}

/** The paragraphs around the current words, shown while paused. */
function Context({ content, from, to, lang, pick }: { content: BookContent; from: number; to: number; lang?: string; pick(word: number): void }) {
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
    <div className="context" ref={ref} lang={lang} onClick={(e) => {
      const w = (e.target as Element).closest<HTMLElement>('[data-w]');
      if (w) pick(Number(w.dataset.w));
    }}>
      {blocks.map((x) => <BlockView key={x.start} block={x.block} start={x.start} from={from} to={to} />)}
    </div>
  );
}

export function FastMode({ content, words, lang, start, jump, settings, change, playing, setPlaying, move }: Props) {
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

  const live = useRef({ settings, pace, move });
  live.current = { settings, pace, move };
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
      timer = setTimeout(() => {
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

  const group = words.text.slice(at, end).filter(Boolean);
  return (
    <main className="fast">
      <div className="hit" onClick={() => setPlaying(!playing)}><Stage group={group} settings={settings} lang={lang} /></div>
      {playing ? <div className="context" /> : <Context content={content} from={at} to={end} lang={lang} pick={go} />}
      <div className="controls">
        <div className="stepper" role="group" aria-label="Speed">
          <button className="icon" aria-label="Slower" title="Slower (Down)" onClick={() => speed(-WPM_STEP)}><Icon name="minus" /></button>
          <output><strong>{settings.wpm}</strong> words a minute</output>
          <button className="icon" aria-label="Faster" title="Faster (Up)" onClick={() => speed(WPM_STEP)}><Icon name="plus" /></button>
        </div>
        <div className="row transport">
          <button className="icon" aria-label="Back one sentence" title="Back one sentence (Left)" onClick={() => go(previousSentence(words, atRef.current))}><Icon name="rewind" /></button>
          <button className="play" aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)" onClick={() => setPlaying(!playing)}><Icon name={playing ? 'pause' : 'play'} size={26} /></button>
          <button className="icon" aria-label="Forward one sentence" title="Forward one sentence (Right)" onClick={() => go(nextSentence(words, atRef.current))}><Icon name="forward" /></button>
        </div>
        <div className="chunk"><span>Words at once</span>
          <div className="seg" role="group" aria-label="Words at once">
            {([1, 2, 3] as const).map((n) => <button key={n} aria-pressed={size === n} title={`Press ${n}`} onClick={() => change({ chunk: n })}>{n}</button>)}
          </div>
        </div>
      </div>
    </main>
  );
}
