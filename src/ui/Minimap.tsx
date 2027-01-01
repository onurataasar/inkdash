import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COLS, lineOf, mapBook, wordAt, type BookMap } from '../core/minimap';
import type { BookContent } from '../core/model';
import type { Note } from '../core/notes';
import { useRoom } from './pages';
import { t } from '../text';

const LINE = 3, WIDTH = 58;

const Chapters = memo(function Chapters({ content, height }: { content: BookContent; height: number }) {
  const tops = content.toc.filter((t) => t.depth === 0 && t.word > 0).map((t) => (t.word / content.words) * height);
  // Breaks closer than this would melt into one.
  let last = -9;
  return <>{tops.filter((y) => y - last >= 4 && (last = y, true)).map((y) => <i key={y} className="break" style={{ top: y }} />)}</>;
});

/**
 * The book in miniature. The thin bar is the whole book with its chapters; the
 * column beside it shows the shape of the text around the current place.
 */
export function Minimap({ content, place, open, notes, hits, theme, lang, about, jump }: {
  content: BookContent; place: number;
  /** Words on the open pages, or in the current sentence. */
  open: [number, number];
  notes: Note[]; hits: number[]; theme: string; lang?: string;
  about(word: number): { chapter: string; page: string; text: string };
  /** `first` is false while the pointer is dragged on. */
  jump(word: number, first: boolean): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { h } = useRoom(box);
  const [map, setMap] = useState<BookMap | null>(null);
  useEffect(() => {
    // After the book itself is on the screen: a long one takes a moment.
    setMap(null);
    const t = setTimeout(() => setMap(mapBook(content)), 60);
    return () => clearTimeout(t);
  }, [content.sections]);

  const rows = Math.ceil(h / LINE), total = map?.word.length ?? 0;
  const here = map ? lineOf(map, place) : 0;
  const first = Math.max(0, Math.min(total - rows, here - Math.floor(rows / 2)));
  // While dragging, the column stays still under the pointer.
  const [held, setHeld] = useState<number | null>(null);
  const top = held ?? first;

  const draw = () => {
    const c = canvas.current;
    if (!c || !map || !h) return;
    const dpr = devicePixelRatio || 1, css = getComputedStyle(c);
    c.width = Math.round(WIDTH * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const text = css.getPropertyValue('--text-muted'), head = css.getPropertyValue('--heading'), unit = WIDTH / COLS;
    for (let i = top; i < Math.min(total, top + rows); i++) {
      const y = (i - top) * LINE, k = map.kind[i];
      if (k === 'gap') continue;
      g.fillStyle = k === 'head' ? head : text;
      if (k === 'picture') { g.globalAlpha = 0.3; g.fillRect(WIDTH * 0.2, y, WIDTH * 0.6, LINE); continue; }
      g.globalAlpha = k === 'head' ? 1 : 0.6;
      for (let r = map.from[i]; r < map.from[i + 1]; r += 2) g.fillRect(map.runs[r] * unit, y + (k === 'head' ? 0 : 0.5), map.runs[r + 1] * unit, k === 'head' ? 2.6 : 1.7);
    }
  };
  useLayoutEffect(draw, [map, top, rows, h, total]);
  useEffect(draw, [theme]); // The new colours are in place only after the layout effects.

  const y = (word: number) => (lineOf(map!, word) - top) * LINE;
  const marks = useMemo(() => [
    ...notes.map((n) => ({ key: n.id, kind: n.kind as string, word: n.from })),
    ...hits.map((word) => ({ key: `h${word}`, kind: 'hit', word })),
  ], [notes, hits]);

  const [tip, setTip] = useState<{ word: number; y: number } | null>(null);
  const find = (e: React.PointerEvent | PointerEvent, whole: boolean) => {
    const r = box.current!.getBoundingClientRect(), py = Math.max(0, Math.min(r.height - 1, e.clientY - r.top));
    const word = whole || !map ? Math.round((py / r.height) * (content.words - 1)) : wordAt(map, top + Math.floor(py / LINE), ((e.clientX - r.left - 16) / WIDTH) * COLS);
    return { word: Math.min(content.words - 1, word), y: py };
  };
  const press = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const whole = e.clientX - box.current!.getBoundingClientRect().left < 14;
    if (!whole) setHeld(top);
    let frame = 0, at = find(e, whole);
    jump(at.word, true);
    const drag = (ev: PointerEvent) => {
      const next = find(ev, whole);
      if (next.word === at.word) return;
      at = next;
      setTip(at);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => jump(at.word, false));
    };
    const drop = () => {
      removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
      setHeld(null);
    };
    addEventListener('pointermove', drag); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  };
  const info = tip && about(tip.word);
  const part = (word: number) => `${(word / content.words) * 100}%`;
  return (
    <aside className="minimap" ref={box} aria-label={t.read.map} onPointerDown={press} onPointerLeave={() => setTip(null)}
      onPointerMove={(e) => { if (held === null) setTip(find(e, e.clientX - box.current!.getBoundingClientRect().left < 14)); }}>
      <div className="whole">
        <i className="read" style={{ height: part(place) }} />
        <Chapters content={content} height={h} />
        {marks.map((m) => <i key={m.key} className="mark" data-kind={m.kind} style={{ top: part(m.word) }} />)}
        <i className="now" style={{ top: part(place) }} />
      </div>
      <div className="near">
        {map && <>
          <i className="past" style={{ height: Math.max(0, y(open[0])) }} />
          <i className="view" style={{ top: y(open[0]), height: Math.max(LINE, y(Math.max(open[0], open[1] - 1)) - y(open[0]) + LINE) }} />
          <canvas ref={canvas} style={{ width: WIDTH, height: h }} />
          <i className="now" style={{ top: y(place) }} />
          {marks.map((m) => { const at = y(m.word); return at >= 0 && at < h && <i key={m.key} className="mark" data-kind={m.kind} style={{ top: at }} />; })}
        </>}
      </div>
      {info && <div className="maptip" style={{ top: Math.max(0, Math.min(h - 120, tip.y - 40)) }}>
        <small>{[info.chapter, info.page].filter(Boolean).join(', ')}</small><p lang={lang}>{info.text}</p>
      </div>}
    </aside>
  );
}
