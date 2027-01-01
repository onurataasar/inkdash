import { expect, it } from 'vitest';
import { contentsFromText, poorContents } from '../src/core/contents';
import { Finder } from '../src/core/find';
import { gutenbergStart } from '../src/core/gutenberg';
import { ContentBuilder, flattenWords, type BlockKind } from '../src/core/model';
import { chunkBefore, chunkEnd, nextSentence, sentenceStart } from '../src/core/rsvp';
import { chapterName, matches } from '../src/core/text';

const prose = (n: number) => Array(n).fill('kelime').join(' ') + '.';
const book = (lines: (string | [BlockKind, string])[]) => {
  const b = new ContentBuilder();
  for (const l of lines) b.add(typeof l === 'string' ? { k: 'p', t: l } : { k: l[0], t: l[1] });
  return b.finish();
};

it('writes capital chapter names in normal case', () => {
  expect(chapterName('CHAPTER XI THE INSURRECTION IN BULGARIA')).toBe('Chapter XI · The Insurrection in Bulgaria');
  expect(chapterName('Chapter 2. The Carpet-Bag.')).toBe('Chapter 2 · The Carpet-Bag.');
  expect(chapterName('BİRİNCİ BÖLÜM: IŞIK', 'tr')).toBe('Birinci Bölüm: Işık');
  expect(chapterName('CIVIL WAR')).toBe('Civil War');
  expect(chapterName('Loomings')).toBe('Loomings');
  expect(chapterName('HENRY VIII', 'xx-broken-')).toBe('Henry VIII');
});
it('finds text with its place, without minding accents, dashes or case', () => {
  const c = book(['Ilk satir burada.', 'Küçük İstanbul—büyük bir şehir. istanbul!']);
  const { matches } = new Finder(c).find('ISTANBUL');
  expect(matches.map((m) => [m.word, m.last, m.text])).toEqual([[4, 4, 'İstanbul'], [8, 8, 'istanbul']]);
  expect(flattenWords(c).text[4].slice(matches[0].from, matches[0].to)).toBe('İstanbul');
  const [m] = new Finder(c).find('bul büyük').matches;
  expect(m).toBeUndefined();
  expect(new Finder(c).find('buyuk  bir').matches[0]).toMatchObject({ word: 5, last: 6, text: 'büyük bir', before: 'Küçük İstanbul—' });
  expect(new Finder(c).find('k').matches).toEqual([]);
});
it('steps back to the group that led here', () => {
  const w = flattenWords(book(['One two three four, five six seven eight nine.']));
  for (const size of [1, 2, 3]) {
    let i = 0;
    while (i < w.text.length) { const n = chunkEnd(w, i, size); if (n < w.text.length) expect(chunkEnd(w, chunkBefore(w, n, size), size)).toBe(n); i = n; }
  }
});
it('opens Gutenberg books at the first chapter', () => {
  const b = new ContentBuilder();
  b.add({ k: 'p', t: 'Licence words here.' });
  b.add({ k: 'p', t: '*** START OF THE PROJECT GUTENBERG EBOOK TURKEY ***' });
  b.mark('Turkey; the Awakening'); b.add({ k: 'h1', t: 'Turkey' }); b.add({ k: 'p', t: prose(150) });
  b.mark('CONTENTS'); b.add({ k: 'p', t: prose(200) });
  const at = b.words;
  b.mark('CHAPTER I'); b.add({ k: 'h2', t: 'CHAPTER I' }); b.add({ k: 'p', t: prose(900) });
  const c = b.finish();
  expect(gutenbergStart(c, 'Turkey; the Awakening of Turkey')).toBe(at);
  expect(gutenbergStart({ ...c, toc: [] })).toBe(12);
  expect(gutenbergStart(book([prose(50)]))).toBe(0);
});
it('makes a chapter list from Turkish chapter lines, and skips the contents page', () => {
  const c = book(['Birinci Bölüm', 'İkinci Bölüm', 'Üçüncü Bölüm', 'Dördüncü Bölüm', prose(300), 'Birinci Bölüm', prose(5000), 'İkinci Bölüm', 'Yolculuk', prose(5000), 'III. Kısım', prose(5000)]);
  c.toc = [{ title: 'Başla', depth: 0, word: 0 }];
  expect(poorContents(c)).toBe(true);
  expect(contentsFromText(c).map((t) => t.title).slice(-3)).toEqual(['Birinci Bölüm', 'İkinci Bölüm', 'III. Kısım']);
});
it('takes numbers that count up, but not page numbers', () => {
  expect(contentsFromText(book(['1', prose(2000), '2', prose(2000), '3', prose(2000)])).map((t) => t.title)).toEqual(['1', '2', '3']);
  expect(contentsFromText(book(Array.from({ length: 30 }, (_, i) => [String(i + 1), prose(250)]).flat()))).toEqual([]);
});
it('finds titles that a contents page names', () => {
  const c = book(['İçindekiler', 'Kayıp Ada 7', 'Uzun Gece 50', 'Dönüş 90', prose(100), 'Kayıp Ada', prose(4000), 'Uzun Gece', prose(4000), 'Dönüş', prose(4000)]);
  expect(contentsFromText(c).map((t) => t.title)).toEqual(['Kayıp Ada', 'Uzun Gece', 'Dönüş']);
});
it('tells real sentence ends from abbreviations, ordinals and cries', () => {
  const split = (t: string) => {
    const w = flattenWords(book([t])), out: string[] = [];
    for (let i = 0; i < w.text.length;) { const n = nextSentence(w, i); const end = n === w.text.length - 1 && sentenceStart(w, n) !== n ? n + 1 : n; out.push(w.text.slice(i, Math.max(end, i + 1)).join(' ')); i = Math.max(end, i + 1); }
    return out;
  };
  const one = (t: string) => expect(split(t)).toEqual([t]);
  one('M.Ö. 3. yüzyılda demir vb. malzemeler kullanıldı.');
  one('Bu kitabın 4. Bölüm başlığı budur.');
  one('But, alas! either the locks were too large.');
  one('“Nereye gidiyorsun?” diye sordu annesi.');
  one('Written by J. R. Smith of the U.S. Navy, see p. 12 for more.');
  expect(split('Hiçbir şey söylemedi o. Peki neden?')).toEqual(['Hiçbir şey söylemedi o.', 'Peki neden?']);
  expect(split('So do I. Then we left in 1984. It rained.')).toEqual(['So do I.', 'Then we left in 1984.', 'It rained.']);
});
it('searches the library in Turkish and by several words', () => {
  for (const q of ['istanbul', 'hatırası', 'HATIRASI istan', 'cigdem']) expect(matches(q, 'İSTANBUL HATIRASI', 'Çiğdem')).toBe(true);
  expect(matches("alice's carroll", 'Alice’s Adventures', 'Lewis Carroll')).toBe(true);
  expect(matches('whale', 'Emma', 'Austen')).toBe(false);
  expect(matches('', 'x')).toBe(true);
});
