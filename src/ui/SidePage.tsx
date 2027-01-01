import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countWords, sectionAt, type BookContent } from '../core/model';
import { fontFamily, type Settings } from '../core/settings';
import { BlockView } from './blocks';
import { screenOf, useRoom } from './pages';
import { t } from '../text';

const PAD = 36, PAD_Y = 30, GAP = 2 * PAD;

/** One page beside fast mode. It marks the words from `start` to `end` and turns by itself. */
export function SidePage({ id, content, lang, start, end, settings, pick }: {
  id: string; content: BookContent; lang?: string; start: number; end: number; settings: Settings; pick(word: number): void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const room = useRoom(area);
  const [screen, setScreen] = useState(0);
  const [layout, setLayout] = useState(0);
  const section = content.sections[start === 0 ? 0 : sectionAt(content, start)];
  const width = Math.floor(Math.min(settings.pageSize * 36, room.w - 2 * PAD)), height = room.h - 2 * PAD_Y;
  const blocks = useMemo(() => {
    let at = section.start;
    return section.blocks.map((b, i) => {
      const s = at;
      at += countWords(b.t);
      return <BlockView key={`${section.start}-${i}`} block={b} start={s} id={id} ready={() => setLayout((n) => n + 1)} />;
    });
  }, [section, id]);
  // The words change many times a second, so they are marked directly
  // instead of rendering the page again.
  useLayoutEffect(() => {
    const box = flow.current;
    if (!box) return;
    const marked: Element[] = [];
    for (let w = start; w < end; w++) { const el = box.querySelector(`[data-w="${w}"]`); if (el) marked.push(el); }
    marked.forEach((el) => el.classList.add('here'));
    if (marked[0]) setScreen(screenOf(box, marked[0], width + GAP));
    return () => marked.forEach((el) => el.classList.remove('here'));
  }, [start, end, blocks, width, height, layout, settings.pageSize, settings.lineHeight, settings.pageFont]);
  return (
    <aside className="beside" aria-label={t.read.page} ref={area}>
      {room.w > 0 && <div className="sheet" style={{ width: width + GAP }} onClick={(e) => {
        const w = (e.target as Element).closest<HTMLElement>('[data-w]');
        if (w) pick(Number(w.dataset.w));
      }}>
        <div className="window" style={{ height }}><div className="flow" ref={flow} lang={lang} style={{
          fontFamily: fontFamily(settings.pageFont), fontSize: settings.pageSize, lineHeight: settings.lineHeight, columnWidth: width, columnGap: GAP, height,
          transform: `translateX(${-screen * (width + GAP)}px)`, '--page-h': `${height}px`,
        } as React.CSSProperties}>{blocks}</div></div>
      </div>}
    </aside>
  );
}
