// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { getLookup } from '../electron/lookup';
import { bookLanguage, clean, lookUp, readEntry, readTranslations, shorten, turkishStems } from '../src/core/lookup';
import { levels, pickSound } from '../src/core/sounds';
import { parseTxt } from '../src/core/txt';

const form = (of: string) => `<span>plural of <span class="form-of-definition-link"><a title="${of}">${of}</a></span></span>`;
const article = (title: string, extract: string, more = {}) => ({ title, extract, fullurl: `https://x/${title}`, ...more });

it('explains the word itself when the text has a form of it', async () => {
  const asked: string[] = [];
  const found = await lookUp(async (url) => {
    asked.push(url);
    if (url.includes('wikipedia')) return '{}';
    return JSON.stringify({ en: [{ partOfSpeech: 'Noun', definitions: url.endsWith('whales') ? [{ definition: form('whale') }] : [{ definition: '' }, { definition: 'Any large <a>cetacean</a>.' }] }] });
  }, 'Whales', 'en', 'en', false);
  expect(found.entry).toMatchObject({ word: 'whale', senses: [{ kind: 'Noun', means: ['Any large cetacean.'] }] });
  expect([found.article, found.articleFirst, asked.length]).toEqual([undefined, false, 3]);
});
it('finds the Turkish word below its endings', async () => {
  const pages: Record<string, string> = {
    kitaplar: '<h2>Türkçe</h2><h3>Ad</h3><p>kitaplar</p><ol><li>kitap sözcüğünün çoğul çekimi</li></ol>',
    kitap: '<h2>Azerice</h2><h3>Ad</h3><ol><li>yanlış</li></ol><h2>Türkçe</h2><h3>Köken</h3><ol><li>Arapça</li></ol><h3>Ad</h3><ol><li>basılı yaprakların bütünü<dl><dd>Bir örnek.</dd></dl></li><li>eser:</li></ol>',
  };
  const { entry } = await lookUp(async (url) => {
    const p = new URL(url).searchParams;
    if (url.includes('wikipedia')) return '{}';
    return JSON.stringify({ query: { pages: p.get('titles')!.split('|').map((title) => (pages[title] ? { title, ...(p.has('prop') && { extract: pages[title] }) } : { title, missing: true })) } });
  }, 'kitaplarımızdan', 'tr');
  expect(entry).toMatchObject({ word: 'kitap', senses: [{ kind: 'Ad', means: ['basılı yaprakların bütünü', 'eser'] }] });
  expect(turkishStems('yürüyordu')).toContain('yürümek');
  expect(turkishStems('kitabı')).toContain('kitap');
  expect(readEntry('<h2>Türkçe</h2>', 'x', 'tr')).toBeUndefined();
});
const whale = `==English==
===Etymology 1===
====Noun====
# {{lb|en|...}} A mammal
=====Derived terms=====
* {{l|en|whaler}}
=====Translations=====
{{trans-top|large sea mammal}}
* Turkic:
*: Turkish: {{t+|tr|balina}}, {{t|tr|[[deniz]] [[memeli|memelisi]]}}
* Ukrainian: {{t+|uk|кит|m}}
{{trans-bottom}}
{{checktrans-top}}
* Turkish: {{t-check|tr|yanlış}}, {{t|tr|yanlış}}
{{trans-bottom}}
====Verb====
=====Translations=====
* Turkish: {{tt+|tr|balina avlamak}}
==Dutch==
===Verb===
* Turkish: {{t|tr|başka}}`;
it('gives the meaning in the language of the app, whatever the book is in', async () => {
  const words: Record<string, string> = { whale, see: '==English==\n===Verb===\n* Turkish: {{t+|tr|görmek}}\n===Noun===\n* Turkish: {{t|tr|piskoposluk}}', saw: '==English==\n===Noun===\n* Turkish: {{t+|tr|testere}}' };
  const get = async (url: string) => {
    const at = new URL(url), p = at.searchParams, all = p.get('titles')?.split('|') ?? [];
    if (at.pathname.includes('definition')) {
      const w = at.pathname.split('/').at(-1)!, d = (definition: string) => ({ definition });
      return JSON.stringify({ en: { whales: [{ partOfSpeech: 'Noun', definitions: [d(form('whale'))] }], whale: [{ partOfSpeech: 'Noun', definitions: [d('A mammal.')] }], saw: [{ partOfSpeech: 'Noun', definitions: [d('A tool.')] }, { partOfSpeech: 'Verb', definitions: [d(form('see'))] }], forecastle: [{ partOfSpeech: 'Noun', definitions: [d('A deck.')] }] }[w] });
    }
    if (at.host === 'tr.wikipedia.org') return JSON.stringify({ query: { pages: [article('Balina', 'Balinalar memelidir.')] } });
    if (at.host === 'en.wikipedia.org') return JSON.stringify({ query: { pages: [all[0] === 'whales' ? article('Whale', 'Whales are mammals.', { langlinks: [{ title: 'Balina' }] }) : article('Forecastle', 'A deck.')] } });
    return JSON.stringify({ query: { pages: all.map((title) => (at.host.startsWith('en') && words[title] ? { title, revisions: [{ slots: { main: { content: words[title] } } }] } : { title, missing: true })) } });
  };
  expect(await lookUp(get, 'whales', 'en', 'tr')).toMatchObject({ entry: { word: 'whale', lang: 'tr', senses: [{ kind: 'Noun', means: ['balina, deniz memelisi'] }] }, article: { title: 'Balina', lang: 'tr' } });
  expect((await lookUp(get, 'saw', 'en', 'tr')).entry).toMatchObject({ word: 'saw', senses: [{ means: ['testere'] }, { kind: 'Verb', of: 'see', means: ['görmek'] }] });
  // No Turkish to be had: the English one, which says that it is.
  expect(await lookUp(get, 'forecastle', 'en', 'tr')).toMatchObject({ entry: { lang: 'en', senses: [{ means: ['A deck.'] }] }, article: { lang: 'en' } });
  expect(readTranslations(whale, 'English', 'tr').senses).toEqual([{ kind: 'Noun', means: ['balina, deniz memelisi'] }, { kind: 'Verb', means: ['balina avlamak'] }]);
  expect(readEntry('<h2>Türkçe</h2><ol><li>yanlış</li></ol><h2>Almanca</h2><h3>Ad</h3><ol><li>balina</li></ol>', 'Wal', 'de', 'tr')).toMatchObject({ lang: 'tr', senses: [{ means: ['balina'] }] });
});
it('explains a Turkish word in English when the app is in English', async () => {
  const { entry } = await lookUp(async (url) => {
    const at = new URL(url);
    if (at.pathname.includes('definition')) return JSON.stringify(decodeURIComponent(at.pathname).endsWith('/kitap') ? { tr: [{ partOfSpeech: 'Noun', definitions: [{ definition: 'book' }] }] } : { az: [] });
    return JSON.stringify({ query: { pages: (at.searchParams.get('titles') ?? '').split('|').map((title) => (['kitap', 'kitaplar'].includes(title) && at.host.startsWith('en.wikt') ? { title } : { title, missing: true })) } });
  }, 'kitaplarımızdan', 'tr', 'en');
  expect(entry).toMatchObject({ word: 'kitap', lang: 'en', senses: [{ means: ['book'] }] });
});
it('puts the article first for names, past pages that only list meanings', async () => {
  const found = await lookUp(async (url) => {
    if (url.includes('wiktionary')) return null;
    return JSON.stringify({ query: { pages: url.includes('gsrsearch') ? [article('Mercury (planet)', 'A planet.', { index: 2 }), article('Mercury', 'May refer to', { index: 1, pageprops: { disambiguation: '' } })] : [article('Mercury', 'May refer to', { pageprops: { disambiguation: '' } })] } });
  }, 'Mercury', 'en');
  expect(found).toMatchObject({ articleFirst: true, article: { title: 'Mercury (planet)', text: 'A planet.' } });
});
it('fails only when nothing could be reached', async () => {
  await expect(lookUp(async () => { throw new Error('offline'); }, 'word', 'en')).rejects.toThrow('offline');
});
it('tidies what was selected and what comes back', () => {
  expect([clean(' “Queequeg’s, '), clean('New  Bedford.'), clean('—')]).toEqual(['Queequeg', 'New Bedford', '']);
  expect(shorten(`${'First one ends here. '.repeat(12)}${'And then it goes on '.repeat(20)}`)).toMatch(/ends here\.$/);
  const book = (text: string) => parseTxt(new TextEncoder().encode(text.repeat(40)), 'x.txt').content;
  expect([bookLanguage(book('Bir adam ve bir kadın bu evde çok mutluydu.\n\n'), undefined, 'en'), bookLanguage(book('abc def\n\n'), undefined, 'tr'), bookLanguage(book('x y\n\n'), 'en-US', 'tr')]).toEqual(['tr', 'tr', 'en']);
});
it('only ever gets pages of Wikipedia and Wiktionary, and waits when they are busy', async () => {
  const ok = 'https://en.wiktionary.org/api/rest_v1/page/definition/x';
  for (const bad of ['https://example.org/w/api.php?', 'https://en.wikipedia.org.evil.com/w/api.php?', 'http://en.wikipedia.org/w/api.php?', 'https://en.wikipedia.org/wiki/X', 7]) await expect(getLookup(bad, 'a')).rejects.toThrow('address');
  const answers = [new Response('', { status: 429, headers: { 'retry-after': '0' } }), new Response('yes')];
  expect(await getLookup(ok, 'a', async () => answers.shift()!)).toBe('yes');
  expect(await getLookup(ok, 'a', async () => new Response('', { status: 404 }))).toBeNull();
});
it('mixes two sounds at most', () => {
  expect(pickSound(pickSound(pickSound([], 'rain'), 'fire'), 'wind')).toEqual(['fire', 'wind']);
  expect(pickSound(['fire', 'wind'], 'fire')).toEqual(['wind']);
  expect(levels(['rain'], 0.5, 0.9)).toEqual({ rain: 0.25 });
  expect(levels(['rain', 'fire'], 1, 0).rain).toBe(1);
  expect(levels([], 1, 0.5)).toEqual({});
});
