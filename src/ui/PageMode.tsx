import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, sectionAt, type BookContent, type FlatWords } from '../core/model';
import { nextSentence, sentenceStart } from '../core/rsvp';
import type { Settings } from '../core/settings';
import { BlockView } from './blocks';
import { Icon } from './Icon';

interface Props {
  id: string; content: BookContent; words: FlatWords; lang?: string; start: number; jump: number; settings: Settings;
  move(word: number, finished?: boolean): void;
  /** Reports the number of words on a page that was turned forward. */
  /** Word ranges of saved sentences. */
  saved?: [number, number][];
  turned?(words: number): void;
  /** Set beside the fast mode: shows the words from `start` up to here and turns pages by itself. */
  follow?: number;
}
type Target = { section: number; to: 'start' | 'end' | number };
/** Space around the text of one page, and the line between two pages. */
const PAD = 60, PAD_Y = 44, LINE = 2;

/** Lays a section out in CSS columns and shows one screen of them at a time. */
export function PageMode({ id, content, words, lang, start, jump, settings, move, turned, saved, follow }: Props) {
  const beside = follow !== undefined;
  const pad = beside ? 36 : PAD, padY = beside ? 30 : PAD_Y;
  const GAP = 2 * pad + LINE;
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

  const lineMax = settings.pageSize * 36;
  const cols = settings.columns === 'auto' && room.w >= 900 ? 2 : 1;
  const colW = Math.floor(Math.min(lineMax, (room.w - 2 * pad - (cols - 1) * GAP) / cols));
  const height = room.h - 2 * padY;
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
    if (by > 0) {
      const end = section.start + section.words;
      turned?.(((next < spreads ? wordAt(next) : undefined) ?? end) - (wordAt(spread) ?? end));
    }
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
    if (beside) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).matches('input:not([type=range]), select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['ArrowRight', 'PageDown', 'ArrowDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); turnRef.current(1); }
      else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(e.key) || e.key === ' ') { e.preventDefault(); turnRef.current(-1); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [beside]);
  const wheel = useRef(0);

  // Saved sentences are underlined. The highlight covers the spaces as well.
  useLayoutEffect(() => {
    const box = flow.current;
    if (!box) return;
    const ranges = (saved ?? []).flatMap(([a, b]) => {
      const first = box.querySelector(`[data-w="${Math.max(a, section.start)}"]`);
      const last = box.querySelector(`[data-w="${Math.min(b, section.start + section.words) - 1}"]`);
      if (!first || !last || b <= section.start) return [];
      const r = new Range();
      r.setStart(first, 0);
      r.setEnd(last, last.childNodes.length);
      return [r];
    });
    CSS.highlights.set('saved', new Highlight(...ranges));
    return () => { CSS.highlights.delete('saved'); };
  });

  const ready = useCallback(() => setImages((n) => n + 1), []);
  // The sentence at the current place is highlighted.
  const from = beside ? -1 : content.words ? sentenceStart(words, start) : 0;
  const next = content.words ? nextSentence(words, start) : 0;
  const to = beside ? -1 : next > start ? next : start + 1;
  const blocks = useMemo(() => {
    let at = section.start;
    return section.blocks.map((b, i) => {
      const s = at;
      at += countWords(b.t);
      return <BlockView key={`${section.start}-${i}`} block={b} start={s} id={id} ready={ready} {...(from < at && to > s ? { from, to } : {})} />;
    });
  }, [section, id, ready, from, to]);

  // Beside the fast mode the words change many times a second, so they are
  // marked directly instead of rendering the page again.
  useLayoutEffect(() => {
    if (follow === undefined || !flow.current) return;
    if (start < section.start || start >= section.start + section.words) { setTarget(find(start)); return; }
    const box = flow.current;
    const marked: Element[] = [];
    for (let w = start; w < follow; w++) { const el = box.querySelector(`[data-w="${w}"]`); if (el) marked.push(el); }
    marked.forEach((el) => el.classList.add('here'));
    if (marked[0]) {
      const s = Math.floor((marked[0].getBoundingClientRect().left - box.getBoundingClientRect().left + 2) / step);
      if (s !== spread) setTarget({ section: target.section, to: start });
    }
    return () => marked.forEach((el) => el.classList.remove('here'));
  }, [start, follow, section, spread, step, blocks]);

  const Box = beside ? 'aside' : 'main';
  return (
    <Box className="pages" aria-label={beside ? 'Page' : undefined} onWheel={(e) => {
      if (beside) return;
      if (Math.abs(e.deltaY) < 15 || e.timeStamp - wheel.current < 250) return;
      wheel.current = e.timeStamp;
      turn(e.deltaY > 0 ? 1 : -1);
    }}>
      {beside ? <span /> : <button className="edge" aria-label="Previous page" disabled={target.section === 0 && spread === 0} onClick={() => turn(-1)}><Icon name="back" /></button>}
      <div className="area" ref={area}>
        {room.w > 0 && (
          <div className="sheet" style={{ width: step - LINE }} onClick={(e) => {
            const w = (e.target as Element).closest<HTMLElement>('[data-w]');
            if (!w || getSelection()?.toString()) return;
            const word = Number(w.dataset.w);
            if (!beside) setTarget({ section: target.section, to: word });
            move(word, false);
          }}>
            {cols === 2 && <i className="fold" />}
            <div className="window" style={{ width: step - GAP, height }}><div className="flow" ref={flow} lang={lang} data-font={settings.pageFont} data-testid="flow" style={{
              fontSize: settings.pageSize, lineHeight: settings.lineHeight, columnWidth: colW, columnGap: GAP, height,
              transform: `translateX(${-spread * step}px)`, '--page-h': `${height}px`,
            } as React.CSSProperties}>{blocks}</div></div>
          </div>
        )}
      </div>
      {!beside && <button className="edge" aria-label={atEnd ? 'Mark as finished' : 'Next page'} onClick={() => turn(1)}><Icon name="next" /></button>}
    </Box>
  );
}
