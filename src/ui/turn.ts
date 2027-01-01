/**
 * The turning sheet of the book view. It is made of plain copies of the pages
 * involved, so the real text is never moved and word lookup only finds the
 * real page.
 */
export interface PageShape { cols: number; pw: number; ph: number; pad: number; cw: number; ch: number; top: number }
const STRIPS = 10, TIME = 520;

/**
 * Copies one page of a flow laid out in columns. Each block is placed where
 * the flow has it, so line breaks are the same; a block that runs over from
 * another page is shifted to show the same lines.
 */
export function copyPage(flow: HTMLElement, column: number, shape: PageShape, side: 'left' | 'right', folio: string, kept: [number, number][], stage: HTMLElement): HTMLElement {
  const page = document.createElement('div');
  page.className = 'leaf';
  const box = flow.getBoundingClientRect();
  const left = box.left + column * shape.pw, right = left + shape.cw;
  const text = document.createElement('div');
  text.className = 'flow copy';
  text.lang = flow.lang;
  text.style.cssText = `${flow.style.cssText};transform:none;column-width:auto;column-count:auto;width:${shape.cw}px;height:${shape.ch}px;left:${shape.pad}px;top:${shape.top}px`;
  page.append(text);

  const shifted: { copy: HTMLElement; index: number; top: number }[] = [];
  for (const block of flow.children) {
    const parts = [...block.getClientRects()];
    const r = parts.find((p) => p.height > 0 && p.left < right - 1 && p.right > left + 1);
    if (!r) continue;
    const place = document.createElement('div');
    place.style.cssText = `position:absolute;left:${r.left - left}px;top:${r.top - box.top}px;width:${r.width}px;height:${r.height}px`;
    const copy = block.cloneNode(true) as HTMLElement;
    copy.style.margin = '0';
    place.append(copy);
    text.append(place);
    if (parts.length > 1) {
      // Show only the lines of this page, with room for marks at the sides.
      place.style.clipPath = 'inset(-3px -20px)';
      place.style.height = `${Math.min(r.height, shape.ch - (r.top - box.top))}px`;
      const words = [...block.querySelectorAll('[data-w]')];
      const index = words.findIndex((w) => { const q = w.getClientRects()[0]; return q && q.left >= left - 1 && q.left < right; });
      if (index >= 0) shifted.push({ copy, index, top: words[index].getClientRects()[0].top - box.top });
    }
  }
  stage.append(page);
  const base = text.getBoundingClientRect().top;
  const shifts = shifted.map((s) => s.top - (s.copy.querySelectorAll('[data-w]')[s.index].getClientRects()[0].top - base));
  shifted.forEach((s, i) => { s.copy.style.transform = `translateY(${shifts[i]}px)`; });
  page.remove();

  // Plain text instead of one element for each word keeps the copies light.
  for (const w of text.querySelectorAll<HTMLElement>('[data-w]')) {
    const n = Number(w.dataset.w);
    delete w.dataset.w;
    if (kept.some(([a, b]) => n >= a && n < b)) w.classList.add('kept');
    if (!w.className && !w.childElementCount) w.replaceWith(...w.childNodes);
  }
  text.normalize();
  if (folio) page.append(Object.assign(document.createElement('span'), { className: `folio-no ${side}`, textContent: folio }));
  page.append(Object.assign(document.createElement('i'), { className: `shade ${side}` }));
  return page;
}

const wash = (to: string, p: number, q: number) => `linear-gradient(${to}, rgba(0,0,0,${p.toFixed(3)}), rgba(0,0,0,${q.toFixed(3)}))`;
function cast(side: 'left' | 'right'): HTMLElement {
  return Object.assign(document.createElement('i'), { className: `cast ${side}` });
}

/** One turn. `t` goes from 0, the sheet on the right, to 1, on the left. */
export class Turn {
  t: number;
  private strips: { el: HTMLElement; front: HTMLElement; back: HTMLElement }[] = [];
  private scene = document.createElement('div');
  private casts: { left: HTMLElement; right: HTMLElement };
  private frame = 0;

  constructor(private stage: HTMLElement, private shape: PageShape, readonly by: 1 | -1,
    pages: { front: HTMLElement; back: HTMLElement | null; still: HTMLElement | null }) {
    this.t = by > 0 ? 0 : 1;
    const { pw, ph, cols } = shape, spine = cols === 2 ? pw : 0, sw = pw / STRIPS;
    const half = (side: 'left' | 'right') => {
      const el = document.createElement('div');
      el.className = 'half';
      el.style.cssText = `left:${side === 'left' ? 0 : spine}px;width:${pw}px;height:${ph}px`;
      return el;
    };
    const l = half('left'), r = half('right');
    // The page the sheet has not covered yet still shows the old text.
    if (pages.still) (by > 0 ? l : r).append(pages.still);
    this.casts = { left: cast('left'), right: cast('right') };
    l.append(this.casts.left);
    r.append(this.casts.right);
    if (cols === 2) stage.append(l);
    this.scene.className = 'scene';
    this.scene.style.perspectiveOrigin = `${spine}px 42%`;
    const hinge = document.createElement('div');
    hinge.className = 'hinge';
    hinge.style.cssText = `left:${spine}px;height:${ph}px`;
    for (let k = 0; k < STRIPS; k++) {
      const el = document.createElement('div');
      el.className = 'strip';
      el.style.cssText = `width:${sw + 0.7}px;height:${ph}px`;
      const face = (page: HTMLElement | null, x: number, name: string) => {
        const f = document.createElement('div');
        f.className = `face ${name}`;
        const copy = page ? page.cloneNode(true) as HTMLElement : Object.assign(document.createElement('div'), { className: 'leaf' });
        copy.style.cssText = `left:${x}px;width:${pw}px;height:${ph}px`;
        const dark = document.createElement('i');
        f.append(copy, dark);
        el.append(f);
        return dark;
      };
      const front = face(pages.front, -k * sw, 'front'), back = face(pages.back, -(STRIPS - 1 - k) * sw + 0.7, 'back');
      hinge.append(el);
      this.strips.push({ el, front, back });
    }
    this.scene.append(hinge);
    stage.append(r, this.scene);
    this.paint(this.t);
  }

  /** Bends the sheet: each strip starts where the last one ends, and the outer edge leads. */
  paint(t: number) {
    this.t = t;
    const sw = this.shape.pw / STRIPS;
    this.casts.right.style.opacity = String((1 - t) * 0.8);
    this.casts.left.style.opacity = String(t * 0.8);
    const bend = (v: number) => { const u = Math.max(0, Math.min(1, t * 1.38 - 0.38 * (1 - v))); return Math.PI * u * u * (3 - 2 * u); };
    const front = (a: number) => 0.34 * Math.sin(Math.min(a, Math.PI / 2)), back = (a: number) => 0.2 * Math.sin(Math.max(a, Math.PI / 2));
    let x = 0, z = 0;
    this.strips.forEach((s, k) => {
      const a = bend((k + 0.5) / STRIPS), a0 = bend(k / STRIPS), a1 = bend((k + 1) / STRIPS);
      s.el.style.transform = `translate3d(${x.toFixed(2)}px,0,${z.toFixed(2)}px) rotateY(${(-a).toFixed(4)}rad)`;
      if (a < 1.8) s.front.style.background = wash('90deg', front(a0), front(a1));
      if (a > 1.3) s.back.style.background = wash('270deg', back(a0), back(a1));
      x += sw * Math.cos(a);
      z += sw * Math.sin(a);
    });
    if (this.shape.cols === 1) this.scene.style.opacity = String(Math.min(1, (1 - t) * 3));
  }

  run(to: 0 | 1, done: () => void) {
    cancelAnimationFrame(this.frame);
    const from = this.t, time = TIME * Math.max(0.35, Math.abs(to - from));
    let begin = 0;
    const step = (now: number) => {
      begin ||= now;
      const k = Math.min(1, (now - begin) / time);
      this.paint(from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2));
      if (k < 1) this.frame = requestAnimationFrame(step); else done();
    };
    this.frame = requestAnimationFrame(step);
  }
  remove() { cancelAnimationFrame(this.frame); this.stage.replaceChildren(); }
}
