import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { BookContent } from '../core/model';
import { pageOf } from '../core/pdf-text';
import { pageOfDest } from '../core/pdf-dest';
import { store } from '../platform';
import { Icon } from './Icon';
import { typing } from './keys';
import type { Place } from './Reader';

/** Shows PDF pages as they were made. */
export function PdfMode({ id, content, place, jump, move, turned }: {
  id: string; content: BookContent; place: Place; jump: number; move(p: Place, finished?: boolean): void; turned(words: number): void;
}) {
  const starts = content.pageStarts ?? [0];
  const total = starts.length;
  const locate = () => Math.min(total - 1, place.page ?? pageOf(content, place.word));
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(locate);
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [links, setLinks] = useState<{ to: string; style: CSSProperties }[]>([]);

  useEffect(() => {
    let task: { destroy(): Promise<void> } | undefined, gone = false;
    void (async () => {
      try {
        const [{ openPdf }, data] = await Promise.all([import('../core/pdf'), store.original(id)]);
        if (gone) return;
        const t = openPdf(data);
        task = t;
        const d = await t.promise;
        if (!gone) setDoc(d);
      } catch (e) { console.error(e); if (!gone) setFailed(true); }
    })();
    return () => { gone = true; void task?.destroy(); };
  }, [id]);
  useEffect(() => setPage(locate()), [jump]);
  useLayoutEffect(() => {
    const el = area.current!;
    const o = new ResizeObserver(() => setRoom({ w: el.offsetWidth, h: el.offsetHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!doc || !room.w) return;
    let task: RenderTask | undefined, gone = false;
    void (async () => {
      const p = await doc.getPage(page + 1);
      if (gone) return;
      const size = p.getViewport({ scale: 1 });
      const fit = Math.min((room.w - 40) / size.width, (room.h - 24) / size.height);
      const dpr = window.devicePixelRatio || 1;
      const viewport = p.getViewport({ scale: fit * zoom * dpr });
      // Draw aside first, so the old page stays until the new one is ready.
      const draft = document.createElement('canvas');
      draft.width = Math.floor(viewport.width); draft.height = Math.floor(viewport.height);
      task = p.render({ canvas: draft, viewport });
      try { await task.promise; } catch { return; }
      const c = canvas.current;
      if (gone || !c) return;
      c.width = draft.width; c.height = draft.height;
      c.style.width = `${draft.width / dpr}px`; c.style.height = `${draft.height / dpr}px`;
      c.getContext('2d')!.drawImage(draft, 0, 0);
      c.dataset.page = String(page + 1);
      // Links are laid over the page. Their places are parts of its width and height.
      const found = await p.getAnnotations().catch(() => []);
      const list = await Promise.all(found.filter((a) => a.subtype === 'Link').map(async (a) => {
        const to = a.url ?? await pageOfDest(doc, a.dest).then((n) => (n >= 0 ? `page:${n}` : undefined));
        const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]), [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
        const part = (n: number, of: number) => `${(n / of) * 100}%`;
        return { to, style: { left: part(Math.min(x1, x2), viewport.width), top: part(Math.min(y1, y2), viewport.height), width: part(Math.abs(x2 - x1), viewport.width), height: part(Math.abs(y2 - y1), viewport.height) } };
      }));
      if (!gone) setLinks(list.filter((l) => !!l.to) as { to: string; style: CSSProperties }[]);
    })();
    return () => { gone = true; task?.cancel(); setLinks([]); };
  }, [doc, page, zoom, room]);

  const turn = (by: number) => {
    const n = page + by;
    if (by > 0) turned((starts[n] ?? content.words) - starts[page]);
    if (n >= total) { move({ word: Math.max(0, content.words - 1), page: total - 1 }, true); return; }
    if (n < 0) return;
    setPage(n);
    area.current?.scrollTo(0, by > 0 ? 0 : 1e6);
    move({ word: Math.min(starts[n], Math.max(0, content.words - 1)), page: n });
  };
  const size = (by: number) => setZoom((z) => Math.min(4, Math.max(1, Math.round((z + by) * 4) / 4)));
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if (typing(e)) return;
    const el = area.current!;
    const act: Record<string, () => void> = {
      ArrowRight: () => turn(1), ArrowLeft: () => turn(-1), PageDown: () => turn(1), PageUp: () => turn(-1),
      ' ': () => turn(e.shiftKey ? -1 : 1), '+': () => size(0.25), '=': () => size(0.25), '-': () => size(-0.25), 0: () => setZoom(1),
      ArrowDown: () => (zoom > 1 ? el.scrollBy(0, 80) : turn(1)), ArrowUp: () => (zoom > 1 ? el.scrollBy(0, -80) : turn(-1)),
    };
    if (act[e.key]) { e.preventDefault(); act[e.key](); }
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);
  const wheel = useRef(0);

  return (
    <main className="pages">
      <button className="edge" aria-label="Previous page" disabled={page === 0} onClick={() => turn(-1)}><Icon name="back" /></button>
      <div className="area pdf" ref={area} data-zoomed={zoom > 1} onWheel={(e) => {
        if (zoom > 1 || Math.abs(e.deltaY) < 15 || e.timeStamp - wheel.current < 250) return;
        wheel.current = e.timeStamp;
        turn(e.deltaY > 0 ? 1 : -1);
      }}>
        {failed ? <p className="hint">The PDF file could not be opened. Choose “Text only” in the reading settings to read its text.</p> : <div className="sheetwrap"><canvas ref={canvas} data-testid="pdf" />
          {links.map((l, i) => <a key={i} data-to={l.to} title={l.to.startsWith('page:') ? undefined : l.to} style={l.style} />)}</div>}
      </div>
      <button className="edge" aria-label={page === total - 1 ? 'Mark as finished' : 'Next page'} onClick={() => turn(1)}><Icon name="next" /></button>
      <span className="folio">
        <button className="icon" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => size(-0.25)}><Icon name="minus" size={16} /></button>
        Page {page + 1} of {total}
        <button className="icon" aria-label="Zoom in" onClick={() => size(0.25)}><Icon name="plus" size={16} /></button>
      </span>
    </main>
  );
}
