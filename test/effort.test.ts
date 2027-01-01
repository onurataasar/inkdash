import { expect, it } from 'vitest';
import { sentenceEffort } from '../src/core/effort';
import { ContentBuilder, flattenWords } from '../src/core/model';
import { Pace, nextSentence } from '../src/core/rsvp';

it('gives hard sentences more time and easy ones less, in Turkish and English', () => {
  for (const [easy, hard] of [
    ['O eve gitti ve kapıyı açtı.', 'Muvaffakiyetsizleştiricilerin, mütemadiyen tekerrür eden münakaşalarında, anayasallaştırılmış mülkiyet telakkisinin iktisadi neticelerini, hukuki çerçeveden bağımsız değerlendirdiler.'],
    ['He went home and opened the door.', 'Notwithstanding the jurisprudential considerations, the constitutional interpretation of proprietary entitlement, as subsequently elaborated, presupposes an epistemological commitment, however provisional.'],
  ]) {
    const b = new ContentBuilder();
    for (let i = 0; i < 30; i++) b.add({ k: 'p', t: i === 15 ? hard : `${easy} ${easy.replace(/\S+ /, '')}` });
    const w = flattenWords(b.finish()), e = sentenceEffort(w);
    const at = w.text.indexOf(hard.split(' ')[0]);
    expect(e[at]).toBeGreaterThan(1.2);
    expect(e[at - 1]).toBeLessThan(1.05);
    expect(e[nextSentence(w, at)]).toBeLessThan(1.05);
    // The whole book still takes as long as the chosen speed says.
    expect(new Pace(w, true, e).duration(0, w.text.length, 300)).toBeCloseTo(w.text.length * 200, 0);
  }
});
it('leaves short texts alone', () => {
  const b = new ContentBuilder();
  b.add({ k: 'p', t: 'One short text. Two sentences.' });
  expect([...sentenceEffort(flattenWords(b.finish()))].every((x) => x === 1)).toBe(true);
});
