import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { t } from '../text';

const MAX = 8;

/** A picture over the whole window: scroll to zoom, drag to move, Esc to close. */
export function Lightbox({ src, close }: { src: string; close(): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState({ z: 1, x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  useLayoutEffect(() => box.current?.showModal(), []);

  /** Zooms around a point of the window, so what is under the pointer stays there. */
  const zoom = (by: number, px = innerWidth / 2, py = innerHeight / 2) => setV((o) => {
    const z = Math.max(1, Math.min(MAX, o.z * by));
    if (z === 1) return { z, x: 0, y: 0 };
    const cx = px - innerWidth / 2, cy = py - innerHeight / 2, k = z / o.z;
    return { z, x: cx - (cx - o.x) * k, y: cy - (cy - o.y) * k };
  });
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const shift = (x: number, y: number) => setV((o) => (o.z > 1 ? { ...o, x: o.x + x, y: o.y + y } : o));
    const act: Record<string, () => void> = {
      '+': () => zoom(1.25), '=': () => zoom(1.25), '-': () => zoom(0.8), 0: () => setV({ z: 1, x: 0, y: 0 }),
      ArrowLeft: () => shift(80, 0), ArrowRight: () => shift(-80, 0), ArrowUp: () => shift(0, 80), ArrowDown: () => shift(0, -80),
    };
    if (act[e.key] && !e.ctrlKey) { e.preventDefault(); act[e.key](); }
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);

  return (
    <dialog ref={box} className="lightbox" aria-label={t.read.picture} onClose={close} onWheel={(e) => zoom(Math.exp(-e.deltaY / 500), e.clientX, e.clientY)}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <img src={src} alt="" draggable={false} data-held={held} data-zoomed={v.z > 1} style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` }}
        onDoubleClick={(e) => (v.z > 1 ? setV({ z: 1, x: 0, y: 0 }) : zoom(2.5, e.clientX, e.clientY))}
        onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); } }}
        onPointerMove={(e) => { if (held && v.z > 1) setV((o) => ({ ...o, x: o.x + e.movementX, y: o.y + e.movementY })); }}
        onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} />
      <div className="row zoomer">
        <button className="icon" aria-label={t.zoomOut} disabled={v.z <= 1} onClick={() => zoom(0.8)}><Icon name="minus" /></button>
        <output>{t.percent(Math.round(v.z * 100))}</output>
        <button className="icon" aria-label={t.zoomIn} disabled={v.z >= MAX} onClick={() => zoom(1.25)}><Icon name="plus" /></button>
        <button className="icon" aria-label={t.close} title={t.read.closeHint} autoFocus onClick={close}><Icon name="close" /></button>
      </div>
    </dialog>
  );
}
