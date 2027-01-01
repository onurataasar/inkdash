import type { BookContent } from './model';

/** `of` is the word it explains, when that is not the word looked up. */
export interface Sense { kind: string; means: string[]; of?: string }
/** `lang` is the language of the explanation, not of the word. */
export interface Entry { word: string; senses: Sense[]; url: string; lang: string }
export interface Article { title: string; text: string; url: string; lang: string }
export interface Found { entry?: Entry; article?: Article; articleFirst: boolean }
/** Gets an address; null when there is no such page. */
export type Get = (url: string) => Promise<string | null>;

/** Selected text without the punctuation around it. */
export const clean = (s: string) => s.replace(/\u00ad/g, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/i, '');
/** More than this is not a name or a word, so it is only searched for in the browser. */
export const canLookUp = (s: string) => s.length > 0 && s.length <= 60 && s.split(' ').length <= 6;

const COMMON: Record<string, RegExp> = {
  en: /\b(?:the|and|of|to|that|was|with)\b/gi, tr: /(?<!\p{L})(?:ve|bir|bu|için|gibi|değil|çok|daha)(?!\p{L})/giu,
  de: /\b(?:der|die|und|das|nicht|ist|ein)\b/gi, fr: /\b(?:le|les|et|des|une|est|dans)\b/gi, es: /\b(?:el|los|que|una|las|por|con)\b/gi,
};
/** The language of a book: as it says, or from its most common words. */
export function bookLanguage(content: BookContent, lang: string | undefined, otherwise: string): string {
  const said = lang?.toLowerCase().match(/^[a-z]{2,3}(?![a-z])/)?.[0];
  if (said && said !== 'und') return said;
  const s = content.sections[Math.floor(content.sections.length / 2)];
  const text = s?.blocks.map((b) => b.t).join(' ').slice(0, 20_000) ?? '';
  const best = Object.entries(COMMON).map(([l, r]) => [l, text.match(r)?.length ?? 0] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] >= 5 ? best[0] : otherwise;
}

const api = (site: string, lang: string, p: Record<string, string>) =>
  `https://${lang}.${site}.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', ...p })}`;
const page = (site: string, lang: string, title: string) => `https://${lang}.${site}.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const tidy = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Turkish puts its endings on the word, so shorter forms that could be the word itself, longest first. */
export function turkishStems(word: string): string[] {
  const out: string[] = [], soft: Record<string, string> = { b: 'p', c: 'ç', d: 't', ğ: 'k' };
  for (let n = word.length; n >= Math.max(2, Math.ceil(word.length * 0.3)); n--) {
    const s = word.slice(0, n), back = /[aıou][^aeıioöuü]*$/.test(s);
    if (n > 2) { out.push(s); if (soft[s.at(-1)!]) out.push(s.slice(0, -1) + soft[s.at(-1)!]); }
    if (n < word.length) out.push(s + (back ? 'mak' : 'mek'));
  }
  return out.slice(0, 50);
}

interface Base { word: string; kind: string }
/** The English Wiktionary explains words of every language, in English. `bases` are the words that this one is a form of. */
async function english(get: Get, word: string, lang = 'en', hop = true): Promise<{ entry?: Entry; bases: Base[]; only: boolean }> {
  const raw = await get(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`);
  const list = raw && (JSON.parse(raw) as Record<string, { partOfSpeech: string; definitions: { definition: string }[] }[]>)[lang];
  const bases: Base[] = [];
  if (!list) return { bases, only: false };
  let forms = 0, all = 0;
  const senses = list.map((x) => ({
    kind: x.partOfSpeech,
    means: x.definitions.flatMap((d) => {
      const body = parse(d.definition).body;
      body.querySelectorAll('style, ul, ol, dl').forEach((e) => e.remove());
      const text = tidy(body.textContent).replace(/^[,;:.]\s*/, '');
      if (!text) return [];
      all++;
      const form = body.querySelector('.form-of-definition-link a');
      if (form) {
        forms++;
        const base = (form.getAttribute('title') ?? '').replace(/#.*/, '');
        if (base && base !== word && !bases.some((b) => b.word === base && b.kind === x.partOfSpeech)) bases.push({ word: base, kind: x.partOfSpeech });
      }
      return [text];
    }),
  })).filter((x) => x.means.length);
  const only = all > 0 && forms === all && bases.length > 0;
  // "Plural of whale" says little: show the word itself.
  if (hop && only) { const e = (await english(get, bases[0].word, lang, false)).entry; if (e) return { entry: e, bases, only }; }
  return { entry: senses.length ? { word, senses, url: page('wiktionary', 'en', word), lang: 'en' } : undefined, bases, only };
}

/** Headings that are kinds of words; others, such as "Derived terms", come between those and the translations. */
const KINDS = /^(?:(?:Proper )?Noun|Verb|Adjective|Adverb|Pronoun|Preposition|Conjunction|Interjection|Determiner|Numeral|Number|Article|Particle|Participle|Contraction|(?:Prepositional p|P)hrase|Proverb|Prefix|Suffix)\b/;
/** The translations into one language that a page of the English Wiktionary lists, by kind of word. */
export function readTranslations(source: string, from: string, to: string): { senses: Sense[]; see?: string } {
  const senses: Sense[] = [];
  let kind = '', inside = false, unsure = false, see: string | undefined;
  for (const line of source.split('\n')) {
    const head = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (head) {
      unsure = false;
      if (head[1].length === 2) { inside = head[2] === from; kind = ''; } else if (KINDS.test(head[2])) kind = head[2];
      continue;
    }
    if (!inside) continue;
    if (/\{\{(?:checktrans-top|trans-top)/.test(line)) unsure = line.includes('{{checktrans-top');
    see ??= line.match(/\{\{trans-see\|([^}]*)\}\}/)?.[1].split('|').filter((x) => !x.includes('=')).at(-1)?.replace(/#.*/, '');
    if (unsure) continue;
    const words = [...line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').matchAll(/\{\{tt?\+?\|([a-z-]+)\|([^|{}]+)/g)].filter((m) => m[1] === to).map((m) => tidy(m[2])).filter(Boolean);
    if (!words.length) continue;
    let sense = senses.find((x) => x.kind === kind);
    if (!sense) senses.push((sense = { kind, means: [] }));
    const mean = [...new Set(words)].join(', ');
    if (!sense.means.includes(mean)) sense.means.push(mean);
  }
  return { senses, see };
}

const named = (code: string, names: Intl.DisplayNames) => { try { return names.of(code) ?? code; } catch { return code; } };

/** What a word means in another language: translations, or that language's own Wiktionary on the foreign word. */
async function translate(get: Get, word: string, from: string, to: string, about: { bases: Base[]; only: boolean }): Promise<Entry | undefined> {
  const words: { word: string; kind?: string }[] = about.only ? about.bases.slice(0, 3) : [{ word }, ...about.bases.slice(0, 1)];
  const source = async (titles: string[]) => {
    const raw = await get(api('wiktionary', 'en', { prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.flatMap((w) => [w, `${w}/translations`]).join('|') }));
    const all = (raw ? (JSON.parse(raw) as { query?: { pages?: { title: string; revisions?: { slots: { main: { content: string } } }[] }[] } }).query?.pages : undefined) ?? [];
    return (w: string) => [`${w}/translations`, w].flatMap((x) => all.filter((p) => p.title === x)).map((p) => p.revisions?.[0].slots.main.content ?? '').join('\n');
  };
  if (from === 'en') {
    const text = await source([...new Set(words.map((w) => w.word))]);
    const senses: Sense[] = [], single = about.only && words.every((x) => x.word === words[0].word);
    for (const w of words) {
      let { senses: own, see } = readTranslations(text(w.word), 'English', to);
      // A longer name, such as "musical saw" for "saw", is about one meaning only.
      if (!own.length && see && see !== w.word && !see.includes(' ')) own = readTranslations((await source([see]))(see), 'English', to).senses;
      // "saw" is a tool, and also a form of "see": of "see" only the verb.
      const fit = w.kind ? own.filter((x) => x.kind === w.kind).slice(0, 1) : own.slice(0, words.length > 1 ? 2 : 3);
      for (const x of fit) senses.push(w.kind && !single ? { ...x, of: w.word } : x);
    }
    if (senses.length) return { word: single ? words[0].word : word, senses, url: page('wiktionary', 'en', words[0].word), lang: to };
  }
  return other(get, words[0].word, from, to);
}

const SKIP = /köken|söyleniş|kaynak|çeviri|yazılış|ayrıca|heceleme|etymolog|pronunciation|aussprache|herkunft|prononciation|étymologie|etimolog|pronunciación/i;
/** Entries of the other Wiktionaries are pages with a numbered list of meanings below each kind of word. */
export function readEntry(html: string, word: string, lang: string, site = lang): Entry | undefined {
  // The Turkish one has a part for each language that has the word.
  const part = site === 'tr' && named(lang, new Intl.DisplayNames('tr', { type: 'language' }));
  const senses: Sense[] = [];
  let kind = '', inside = !part;
  for (const el of parse(html).body.querySelectorAll('h2, h3, h4, ol')) {
    if (el.tagName === 'H2') { if (part) inside = tidy(el.textContent).startsWith(part); kind = ''; continue; }
    if (el.tagName !== 'OL') { kind = tidy(el.textContent).replace(/\[.*?\]/g, ''); continue; }
    if (!inside || SKIP.test(kind) || el.parentElement!.closest('ol, ul, dl')) continue;
    const means = [...el.children].flatMap((li) => {
      const c = li.cloneNode(true) as Element;
      c.querySelectorAll('ul, ol, dl, style').forEach((e) => e.remove());
      const text = tidy(c.textContent).replace(/:$/, '');
      return text ? [text] : [];
    });
    if (means.length) senses.push({ kind, means });
  }
  return senses.length ? { word, senses, url: page('wiktionary', site, word), lang: site } : undefined;
}
interface Pages { query?: { pages?: { title: string; missing?: boolean; extract?: string; fullurl?: string; index?: number; pageprops?: { disambiguation?: string }; langlinks?: { title: string }[] }[] } }
const pages = (raw: string | null) => (raw ? (JSON.parse(raw) as Pages).query?.pages ?? [] : []).filter((p) => !p.missing).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

/** The shorter forms of a Turkish word that a Wiktionary has a page for, longest first. */
async function stemsIn(get: Get, site: string, word: string): Promise<string[]> {
  const stems = turkishStems(word);
  const there = new Set(pages(await get(api('wiktionary', site, { titles: stems.join('|') }))).map((p) => p.title));
  return [...new Set(stems)].filter((x) => there.has(x));
}

async function other(get: Get, word: string, lang: string, site = lang, hop = true): Promise<Entry | undefined> {
  let title = word;
  if (lang === 'tr' && hop) {
    const s = (await stemsIn(get, site, word))[0];
    if (!s) return undefined;
    title = s;
  }
  const html = pages(await get(api('wiktionary', site, { prop: 'extracts', titles: title })))[0]?.extract;
  const entry = html ? readEntry(html, title, lang, site) : undefined;
  const base = site === 'tr' && entry?.senses.every((x) => x.means.every((m) => /sözcüğünün .*(?:çekimi|hâli|durumu|biçimi)/.test(m))) && entry.senses[0].means[0].match(/(\S+) sözcüğünün/)?.[1];
  if (hop && base && base !== title) return (await other(get, base, lang, site, false)) ?? entry;
  return entry;
}

/** The word in the app's language when that can be had, otherwise in the book's. */
async function define(get: Get, word: string, book: string, app: string): Promise<Entry | undefined> {
  if (app === 'en' || book === 'en') {
    const words = book === 'tr' ? (await stemsIn(get, 'en', word)).slice(0, 4) : [word];
    for (const w of words) {
      const about = await english(get, w, book);
      if (app === 'en') { if (about.entry) return about.entry; continue; }
      if (!about.entry) return undefined;
      return (await translate(get, w, book, app, about).catch(() => undefined)) ?? about.entry;
    }
    return book === 'en' ? undefined : other(get, word, book);
  }
  return (book !== app ? await translate(get, word, book, app, { bases: [], only: false }).catch(() => undefined) : undefined) ?? other(get, word, book);
}

async function wikipedia(get: Get, text: string, book: string, app: string, name: boolean): Promise<Article | undefined> {
  const want = { prop: 'extracts|info|pageprops', ppprop: 'disambiguation', exintro: '1', explaintext: '1', inprop: 'url' };
  const ask = book === app ? want : { ...want, prop: `${want.prop}|langlinks`, lllang: app, lllimit: 'max' };
  let hits = pages(await get(api('wikipedia', book, { ...ask, titles: text })));
  // No page of that name, or one that only lists meanings.
  const list = hits[0]?.pageprops?.disambiguation !== undefined;
  if (list || (!hits.length && name)) hits = pages(await get(api('wikipedia', book, { ...ask, generator: 'search', gsrsearch: text, gsrlimit: '4', exlimit: '4' })));
  const p = hits.find((x) => x.extract?.trim() && x.pageprops?.disambiguation === undefined);
  const read = (x: typeof p, lang: string) => x?.extract?.trim() ? { title: x.title, text: shorten(x.extract), url: x.fullurl ?? page('wikipedia', lang, x.title), lang } : undefined;
  // The same article in the app's language.
  const same = p?.langlinks?.[0]?.title.replace(/#.*/, '');
  const there = same ? await get(api('wikipedia', app, { ...want, titles: same })).catch(() => null) : null;
  return read(pages(there)[0], app) ?? read(p, book);
}
/** The first sentences, up to about 420 letters. */
export function shorten(text: string, most = 420): string {
  const t = tidy(text.replace(/\(\s*[;,]?\s*\)/g, ''));
  if (t.length <= most) return t;
  const end = Math.max(...[...t.slice(0, most).matchAll(/[\p{Ll}\d)”"][.!?](?=\s+\p{Lu})/gu)].map((m) => m.index + 2), 0);
  return end > most * 0.35 ? t.slice(0, end) : `${t.slice(0, t.lastIndexOf(' ', most))}…`;
}

/** Looks a word or a name of a book up in Wiktionary and Wikipedia, for a reader of the app's language. */
export async function lookUp(get: Get, text: string, book: string, app = book, inSentence = true): Promise<Found> {
  const one = !text.includes(' '), capital = /^\p{Lu}/u.test(text), name = !one || (capital && inSentence);
  const meaning = async () => (await define(get, text.toLocaleLowerCase(book), book, app)) ?? (capital && book !== 'tr' ? define(get, text, book, app) : undefined);
  const [entry, article] = await Promise.allSettled([text.split(' ').length <= 3 ? meaning() : undefined, wikipedia(get, text, book, app, name)]);
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : undefined);
  // Finding nothing only counts when both could be asked.
  if (!ok(entry) && !ok(article)) for (const r of [entry, article]) if (r.status === 'rejected') throw r.reason;
  return { entry: ok(entry), article: ok(article), articleFirst: name };
}
