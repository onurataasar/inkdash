import { afterEach, expect, it } from 'vitest';
import { formatMinutes } from '../src/core/rsvp';
import { en } from '../src/text/en';
import { tr } from '../src/text/tr';
import { setLanguage, t } from '../src/text';

afterEach(() => setLanguage('en'));

it('follows the computer until a language is chosen', () => {
  setLanguage('auto', ['tr-TR', 'en-US']); expect(t).toBe(tr);
  setLanguage('auto', ['en-US', 'tr-TR']); expect(t).toBe(en);
  setLanguage('auto', ['ja-JP']); expect(t).toBe(en);
  setLanguage('tr', ['en-US']); expect(t).toBe(tr);
});
it('writes times and amounts the way each language does', () => {
  expect([formatMinutes(0.4), formatMinutes(80), t.stats.finished(1), t.stats.finished(2), t.find.matches(0), t.find.matches(1)])
    .toEqual(['under a minute', '1 h 20 min', '1 book finished', '2 books finished', 'No matches', '1 match']);
  setLanguage('tr');
  expect([t.timeLeft(formatMinutes(0.4)), t.left(null, formatMinutes(80)), t.words(78572), t.read.done(t.percent(45))])
    .toEqual(['1 dakikadan az kaldı', 'Kitapta 1 sa 20 dk kaldı', '78.572 kelime', '%45 okundu']);
});
it('has no text that was left in English', () => {
  const same: string[] = [];
  const walk = (a: unknown, b: unknown, path: string) => {
    if (typeof a === 'string') { if (a === b && a) same.push(a); } else if (a && typeof a === 'object') for (const k of Object.keys(a)) walk((a as never)[k], (b as never)[k], `${path}.${k}`);
  };
  walk(en, tr, '');
  expect(same).toEqual(['Inkdash']);
});
