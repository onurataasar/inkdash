import { MIN_WPM } from './rsvp';

export type PadKind = 'xbox' | 'playstation' | 'nintendo' | 'other';

/** Buttons by their place in the browser's standard layout, which every known controller is converted to. */
export const PAD = { down: 0, right: 1, left: 2, up: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, padUp: 12, padDown: 13, padLeft: 14, padRight: 15 } as const;
export type PadButton = keyof typeof PAD;

/** Tells the make from the name the system gives, such as "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)". */
export function padKind(id: string): PadKind {
  if (/054c|playstation|dual ?(?:shock|sense)/i.test(id)) return 'playstation';
  if (/057e|nintendo|switch|joy-?con/i.test(id)) return 'nintendo';
  if (/045e|xbox|xinput|x-box/i.test(id)) return 'xbox';
  return 'other';
}
export const padName = (kind: PadKind, id: string) => (/2dc8|8bitdo/i.test(id) ? '8BitDo controller'
  : { xbox: 'Xbox controller', playstation: 'PlayStation controller', nintendo: 'Switch controller', other: 'Controller' }[kind]);

/** What is printed on each button. */
const LABELS: Record<PadKind, Partial<Record<PadButton, string>>> = {
  xbox: { down: 'A', right: 'B', left: 'X', up: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', menu: 'Menu' },
  playstation: { down: '✕', right: '○', left: '□', up: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', menu: 'Options' },
  nintendo: { down: 'B', right: 'A', left: 'Y', up: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', menu: '+' },
  other: { down: 'A', right: 'B', left: 'X', up: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'Back', menu: 'Start' },
};
export const padLabel = (kind: PadKind, b: PadButton) => LABELS[kind][b] ?? '';

/**
 * Speed while the trigger is held: a light press reads slowly, two thirds is
 * the saved speed and a full press goes half as fast again.
 */
export function gasPace(press: number, wpm: number): number {
  const p = Math.min(1, Math.max(0, press)), most = wpm * 1.5;
  const at = p <= 0.66 ? MIN_WPM + (wpm - MIN_WPM) * (p / 0.66) : wpm + (most - wpm) * ((p - 0.66) / 0.34);
  return Math.round(at / 5) * 5;
}

export interface Box { left: number; top: number; right: number; bottom: number }
/** The box to go to from `from` in a direction: near, and as straight ahead as possible. -1 when there is none. */
export function nextBox(from: Box, boxes: Box[], dx: number, dy: number): number {
  let best = -1, least = Infinity;
  const mid = (b: Box) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
  const [fx, fy] = mid(from);
  boxes.forEach((b, i) => {
    const [x, y] = mid(b);
    const ahead = dx ? (x - fx) * dx : (y - fy) * dy;
    if (ahead < 2) return;
    const gap = dx ? Math.max(0, dx > 0 ? b.left - from.right : from.left - b.right) : Math.max(0, dy > 0 ? b.top - from.bottom : from.top - b.bottom);
    // No sideways distance while the boxes overlap, seen from the side.
    const aside = dx ? Math.max(0, b.top - from.bottom, from.top - b.bottom) : Math.max(0, b.left - from.right, from.left - b.right);
    const off = dx ? Math.abs(y - fy) : Math.abs(x - fx);
    const cost = gap + aside * 4 + off * 0.3 + (dx && aside > 0 ? 400 : 0);
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}
