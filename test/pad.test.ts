import { expect, it } from 'vitest';
import { gasPace, nextBox, padKind, padLabel, padName } from '../src/core/pad';

it('tells controllers apart and names their buttons', () => {
  const ids: [string, string, string][] = [
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox', 'A'], ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox', 'A'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation', '✕'], ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation', '✕'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo', 'B'], ['8BitDo Pro 2 (STANDARD GAMEPAD Vendor: 2dc8 Product: 6003)', 'other', 'A'],
  ];
  for (const [id, kind, a] of ids) { expect(padKind(id)).toBe(kind); expect(padLabel(padKind(id), 'down')).toBe(a); }
  expect(padName('other', ids[5][0])).toBe('8BitDo controller');
});
it('sets the pace by pressure', () => {
  expect(gasPace(0, 300)).toBe(100);
  expect(gasPace(0.66, 300)).toBe(300);
  expect(gasPace(1, 300)).toBe(450);
});
it('moves to the nearest thing in a direction', () => {
  const box = (x: number, y: number, w = 100, h = 150) => ({ left: x, top: y, right: x + w, bottom: y + h });
  const grid = [box(120, 0), box(240, 0), box(0, 200), box(120, 200), box(300, -80, 60, 40)];
  expect(nextBox(box(0, 0), grid, 1, 0)).toBe(0);
  expect(nextBox(box(0, 0), grid, 0, 1)).toBe(2);
  expect(nextBox(box(0, 0), grid, -1, 0)).toBe(-1);
  expect(nextBox(box(240, 0), grid, 0, -1)).toBe(4);
});
