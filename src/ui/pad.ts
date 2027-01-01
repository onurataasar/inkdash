import { useSyncExternalStore } from 'react';
import { PAD, nextBox, padKind, type PadButton, type PadKind } from '../core/pad';

/**
 * Game controllers. Presses become the key presses that do the same in the
 * reader, and move the focus everywhere else. The trigger is passed on as a
 * number, for the pace.
 */
export interface PadState {
  kind: PadKind; id: string;
  /** Whether the controller was used last, and not the mouse or keyboard. */
  active: boolean;
  /** How far the right trigger or stick is pressed, from 0 to 1. */
  gas: number;
}
let state: PadState | null = null;
const listeners = new Set<() => void>();
function put(next: PadState | null) {
  if (state === next || (state && next && state.id === next.id && state.active === next.active && state.gas === next.gas)) return;
  state = next;
  document.documentElement.toggleAttribute('data-pad', !!next?.active);
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const padState = () => state;
/** The controller without its trigger, so that pressing it does not render everything again. */
export function usePad(): { kind: PadKind; id: string; active: boolean } | null {
  const key = useSyncExternalStore(subscribe, () => (state ? `${state.kind}|${state.active}|${state.id}` : ''));
  if (!key) return null;
  const [kind, active, ...id] = key.split('|');
  return { kind: kind as PadKind, active: active === 'true', id: id.join('|') };
}
/** Calls back when the trigger goes down or up. */
export function onGas(changed: (held: boolean) => void): () => void {
  let held = (state?.gas ?? 0) > 0;
  return subscribe(() => { const now = (state?.gas ?? 0) > 0; if (now !== held) { held = now; changed(now); } });
}

const key = (k: string, repeat = false) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, repeat, bubbles: true, cancelable: true }));
const visible = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (el as HTMLElement).checkVisibility({ visibilityProperty: true, opacityProperty: false }); };
const CAN_FOCUS = 'button:not(:disabled), input:not(:disabled):not([type=file]), textarea, [data-to]';

/** The list, dialog or panel on top, which the focus stays in. */
const layer = (): Element | null => document.querySelector('.options') ?? [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('.menu') ?? document.querySelector('.panel');

function focusOn(el: HTMLElement) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}
function steer(root: Element, dx: number, dy: number) {
  const all = [...root.querySelectorAll<HTMLElement>(CAN_FOCUS)].filter(visible);
  const open = root.matches('.options') && !root.contains(document.activeElement);
  const now = (open ? root.querySelector('[data-at=true]') : document.activeElement) as HTMLInputElement | null;
  if (!now || !root.contains(now) || !all.includes(now)) {
    const first = root.querySelector<HTMLElement>('[data-at=true], [aria-current=true]') ?? root.querySelector<HTMLElement>('.current .btn, .grid .bare') ?? all[0];
    if (first) focusOn(first);
    return;
  }
  if (dx && now.type === 'range') {
    if (dx > 0) now.stepUp(); else now.stepDown();
    now.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const others = all.filter((el) => el !== now);
  const i = nextBox(now.getBoundingClientRect(), others.map((el) => el.getBoundingClientRect()), dx, dy);
  if (i >= 0) focusOn(others[i]);
}

function back() {
  const top = layer();
  if (top instanceof HTMLDialogElement) { top.close(); return; }
  if (top?.matches('.options')) { (top.parentElement!.querySelector('[role=combobox]') as HTMLElement).click(); return; }
  key('Escape');
}
const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();

/** Does what a button stands for at this moment. */
function act(b: PadButton, repeat: boolean) {
  const reader = document.querySelector<HTMLElement>('.reader');
  const top = layer();
  const way = { padLeft: [-1, 0], padRight: [1, 0], padUp: [0, -1], padDown: [0, 1] }[b as string];
  if (!reader || top) {
    if (way) { steer(top ?? document.querySelector('.library') ?? document.body, way[0], way[1]); return; }
    if (repeat) return;
    if (b === 'down') { const el = document.activeElement as HTMLElement | null; if (el && el !== document.body && (!top || top.contains(el))) el.click(); else steer(top ?? document.body, 0, 1); }
    else if (b === 'right') { if (top) back(); }
    else if (reader && ((b === 'menu' && top?.matches('.panel')) || (b === 'view' && top?.matches('.contents')))) key('Escape');
    else if (!top && (b === 'lb' || b === 'rb')) {
      const tabs = [...document.querySelectorAll<HTMLElement>('.views button')], at = tabs.findIndex((t) => t.ariaCurrent);
      tabs[at + (b === 'rb' ? 1 : -1)]?.click();
    } else if (!top && b === 'menu') press('.libbar [aria-label=Settings]');
    return;
  }
  const fast = reader.dataset.mode === 'fast';
  const keys: Partial<Record<PadButton, string>> = fast
    ? { down: ' ', padLeft: 'a', padRight: 'd', padUp: 'ArrowUp', padDown: 'ArrowDown', lb: 'ArrowLeft', rb: 'ArrowRight', lt: 'PageUp' }
    : { down: reader.dataset.landed === 'true' ? ' ' : 'ArrowRight', padLeft: 'ArrowLeft', padRight: 'ArrowRight', lb: 'ArrowLeft', rb: 'ArrowRight', lt: 'ArrowLeft', ...(reader.dataset.landed !== 'true' && { rt: 'ArrowRight' }) };
  const once: Partial<Record<PadButton, string>> = { right: 'Escape', left: 's', up: 'm', view: 'c' };
  if (keys[b]) key(keys[b], repeat);
  else if (repeat) return;
  else if (b === 'menu') press('.reader [aria-label="Reading settings"]');
  else if (once[b]) key(once[b]);
}

const REPEATS: PadButton[] = ['padLeft', 'padRight', 'padUp', 'padDown', 'lb', 'rb'];
const held = new Map<PadButton, number>();
let frame = 0;
let silent = '';

function poll() {
  const pads = navigator.getGamepads().filter((p) => p?.connected);
  if (!pads.length) { frame = 0; held.clear(); put(null); return; }
  frame = requestAnimationFrame(poll);
  const down = (p: Gamepad, b: PadButton) => {
    const [x = 0, y = 0] = p.axes;
    const stick = { padLeft: x < -0.6 && Math.abs(x) > Math.abs(y), padRight: x > 0.6 && Math.abs(x) > Math.abs(y), padUp: y < -0.6 && Math.abs(y) > Math.abs(x), padDown: y > 0.6 && Math.abs(y) > Math.abs(x) }[b as string];
    const v = p.buttons[PAD[b]];
    return stick || (b === 'lt' || b === 'rt' ? (v?.value ?? 0) > 0.5 : !!v?.pressed);
  };
  // With more than one, the one that was touched last counts.
  const known = pads.filter((p) => p!.mapping === 'standard') as Gamepad[];
  if (!known.length) {
    if (silent !== pads[0]!.id) { silent = pads[0]!.id; dispatchEvent(new CustomEvent('pad-unknown')); }
    return;
  }
  const touched = (p: Gamepad) => p.buttons.some((b) => b.pressed || b.value > 0.1) || p.axes.some((a) => Math.abs(a) > 0.5);
  const pad = known.find(touched) ?? known.find((p) => p.id === state?.id) ?? known[0];
  // Another window is in front: nothing here may move.
  const away = !document.hasFocus();
  const kind = padKind(pad.id);
  const trigger = pad.buttons[PAD.rt]?.value ?? 0, stick = -(pad.axes[3] ?? 0);
  // Triggers that are only on or off read at the saved speed.
  const press = trigger > 0.08 ? (kind === 'nintendo' ? 0.66 : trigger) : stick > 0.25 ? stick : 0;
  const reader = document.querySelector<HTMLElement>('.reader');
  const reading = !layer() && (reader?.dataset.mode === 'fast' || reader?.dataset.landed === 'true');
  put({ kind, id: pad.id, active: (state?.active ?? true) || (touched(pad) && !away), gas: reading && !away ? Math.round(press * 20) / 20 : 0 });
  const now = performance.now();
  for (const b of Object.keys(PAD) as PadButton[]) {
    if (away || !down(pad, b)) { held.delete(b); continue; }
    const due = held.get(b);
    if (due === undefined) { held.set(b, now + 400); act(b, false); } else if (now >= due && REPEATS.includes(b)) { held.set(b, now + 110); act(b, true); }
  }
}

/** Starts listening for controllers. The browser reports one after its first button press. */
export function startPads() {
  const begin = () => { if (!frame) frame = requestAnimationFrame(poll); };
  const other = (e: Event) => { if (e.isTrusted && state?.active) put({ ...state, active: false }); };
  addEventListener('gamepadconnected', begin);
  addEventListener('pointerdown', other);
  addEventListener('keydown', other);
  return () => { removeEventListener('gamepadconnected', begin); removeEventListener('pointerdown', other); removeEventListener('keydown', other); cancelAnimationFrame(frame); frame = 0; };
}
