import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, sectionAt, type BookContent } from '../core/model';
import type { Settings } from '../core/settings';
import { BlockView } from './blocks';
import { Icon } from './Icon';

interface Props {
  id: string; content: BookContent; lang?: string; start: number; jump: number; settings: Settings;
  move(word: number, finished?: boolean): void;
}
type Target = { section: number; to: 'start' | 'end' | number };
const GAP = 72;

/** Lays a section out in CSS columns and shows one screen of them at a time. */
export function PageMode({ id, content, lang, start, jump, settings, move }: Props) {
  const find = (word: number): Target => ({ section: word === 0 ? 0 : sectionAt(content, word), to: word });
  const [target, setTarget] = useState<Target>(() => find(start));
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [spread, setSpread] = useState(0);
  const [spreads, setSpreads] = useState(1);
  const [images, setImages] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const section = content.sections[target.section];

  useLayoutEffect(() => {
    const el = area.current!;
    const read = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const lineMax = settings.pageSize * 34;
  const cols = settings.columns === 'auto' && room.w >= 1060 ? 2 : 1;
  const colW = Math.floor(Math.min(lineMax, (room.w - 2 * 64 - (cols - 1) * GAP) / cols));
  const step = (colW + GAP) * cols;

  const wordAt = useCallback((s: number): number | undefined => {
    const box = flow.current!;
    const spans = box.querySelectorAll<HTMLElement>('[data-w]');
    const left = box.getBoundingClientRect().left;
    let lo = 0, hi = spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (Math.floor((spans[mid].getBoundingClientRect().left - left + 2) / step) < s) lo = mid + 1; else hi = mid;
    }
    return spans[lo] ? Number(spans[lo].dataset.w) : undefined;
  }, [step]);

  // Turn the target into a page each time the layout changes.
  useLayoutEffect(() => {
    if (!room.w || !flow.current) return;
    const box = flow.current;
    const count = Math.max(1, Math.ceil((box.scrollWidth - 1) / step));
    setSpreads(count);
    let s = 0;
    if (target.to === 'end') s = count - 1;
    else if (typeof target.to === 'number' && target.to > section.start) {
      const el = box.querySelector(`[data-w="${target.to}"]`);
      if (el) s = Math.floor((el.getBoundingClientRect().left - box.getBoundingClientRect().left + 2) / step);
    }
    setSpread(Math.min(Math.max(0, s), count - 1));
  }, [target, room, step, colW, settings.pageSize, settings.lineHeight, settings.pageFont, images, section]);

  // Web fonts change the layout when they arrive.
  useEffect(() => { void document.fonts.ready.then(() => setImages((n) => n + 1)); }, [settings.pageFont]);
  const firstJump = useRef(jump);
  useEffect(() => { if (jump !== firstJump.current) { firstJump.current = jump; setTarget(find(start)); } }, [jump]);

  const atEnd = target.section === content.sections.length - 1 && spread >= spreads - 1;
  const turn = (by: 1 | -1) => {
    const next = spread + by;
    if (next >= 0 && next < spreads) {
      const word = wordAt(next) ?? section.start;
      setSpread(next);
      // Keep the word as the anchor, so a resize stays on this page.
      setTarget({ section: target.section, to: word });
      move(Math.min(word, Math.max(0, content.words - 1)), false);
    } else if (by > 0 && target.section < content.sections.length - 1) {
      const n = target.section + 1;
      setTarget({ section: n, to: 'start' });
      move(Math.min(content.sections[n].start, Math.max(0, content.words - 1)), false);
    } else if (by < 0 && target.section > 0) {
      setTarget({ section: target.section - 1, to: 'end' });
      pendingEnd.current = true;
    } else if (by > 0) move(Math.max(0, content.words - 1), true);
  };
  // Going back into a section: its last page is only known after layout.
  const pendingEnd = useRef(false);
  useEffect(() => {
    if (!pendingEnd.current || target.to !== 'end') return;
    pendingEnd.current = false;
    move(wordAt(spread) ?? section.start, false);
  }, [target, spread]);
  // The last page counts as finished as soon as it is reached by turning.
  const turnRef = useRef(turn);
  turnRef.current = turn;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).matches('input:not([type=range]), select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); turnRef.current(1); }
      else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key) || e.key === ' ') { e.preventDefault(); turnRef.current(-1); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const wheel = useRef(0);

  const ready = useCallback(() => setImages((n) => n + 1), []);
  const blocks = useMemo(() => {
    let at = section.start;
    return section.blocks.map((b, i) => { const s = at; at += countWords(b.t); return <BlockView key={`${section.start}-${i}`} block={b} start={s} id={id} ready={ready} />; });
  }, [section, id, ready]);

  return (
    <main className="pages" onWheel={(e) => {
      if (Math.abs(e.deltaY) < 15 || e.timeStamp - wheel.current < 250) return;
      wheel.current = e.timeStamp;
      turn(e.deltaY > 0 ? 1 : -1);
    }}>
      <button className="edge" aria-label="Previous page" disabled={target.section === 0 && spread === 0} onClick={() => turn(-1)}><Icon name="back" /></button>
      <div className="area" ref={area}>
        {room.w > 0 && (
          <div className="sheet" style={{ width: step - GAP }}>
            <div className="flow" ref={flow} lang={lang} data-font={settings.pageFont} data-testid="flow" style={{
              fontSize: settings.pageSize, lineHeight: settings.lineHeight, columnWidth: colW, columnGap: GAP, height: room.h,
              transform: `translateX(${-spread * step}px)`, '--page-h': `${room.h}px`,
            } as React.CSSProperties}>{blocks}</div>
          </div>
        )}
      </div>
      <button className="edge" aria-label={atEnd ? 'Mark as finished' : 'Next page'} onClick={() => turn(1)}><Icon name="next" /></button>
      <span className="folio">Page {spread + 1} of {spreads} in this part</span>
    </main>
  );
}
