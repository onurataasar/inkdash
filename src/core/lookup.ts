import type { BookContent } from './model';

export interface Sense { kind: string; means: string[] }
export interface Entry { word: string; senses: Sense[]; url: string }
export interface Article { title: string; text: string; url: string }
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
  for (let n = word.length; n >= Math.max(2, Math.ceil(word.length * 0.35)); n--) {
    const s = word.slice(0, n), back = /[aıou][^aeıioöuü]*$/.test(s);
    if (n > 2) { out.push(s); if (soft[s.at(-1)!]) out.push(s.slice(0, -1) + soft[s.at(-1)!]); }
    if (n < word.length) out.push(s + (back ? 'mak' : 'mek'));
  }
  return out.slice(0, 50);
}

async function english(get: Get, word: string, lang = 'en', hop = true): Promise<Entry | undefined> {
  const raw = await get(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`);
  const list = raw && (JSON.parse(raw) as Record<string, { partOfSpeech: string; definitions: { definition: string }[] }[]>)[lang];
  if (!list) return undefined;
  let base = '', forms = 0, all = 0;
  const senses = list.map((x) => ({
    kind: x.partOfSpeech,
    means: x.definitions.flatMap((d) => {
      const body = parse(d.definition).body;
      body.querySelectorAll('style, ul, ol, dl').forEach((e) => e.remove());
      const text = tidy(body.textContent).replace(/^[,;:.]\s*/, '');
      if (!text) return [];
      all++;
      const form = body.querySelector('.form-of-definition-link a');
      if (form) { forms++; base ||= form.getAttribute('title') ?? ''; }
      return [text];
    }),
  })).filter((x) => x.means.length);
  // "Plural of whale" says little: show the word itself.
  if (hop && all && forms === all && base && base !== word) { const e = await english(get, base, lang, false); if (e) return e; }
  return senses.length ? { word, senses, url: page('wiktionary', 'en', word) } : undefined;
}

const SKIP = /köken|söyleniş|kaynak|çeviri|yazılış|ayrıca|heceleme|etymolog|pronunciation|aussprache|herkunft|prononciation|étymologie|etimolog|pronunciación/i;
/** Entries of the other Wiktionaries are pages with a numbered list of meanings below each kind of word. */
export function readEntry(html: string, word: string, lang: string): Entry | undefined {
  const senses: Sense[] = [];
  let kind = '', inside = lang !== 'tr';
  for (const el of parse(html).body.querySelectorAll('h2, h3, h4, ol')) {
    if (el.tagName === 'H2') { if (lang === 'tr') inside = /^Türkçe/.test(tidy(el.textContent)); kind = ''; continue; }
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
  return senses.length ? { word, senses, url: page('wiktionary', lang, word) } : undefined;
}
interface Pages { query?: { pages?: { title: string; missing?: boolean; extract?: string; fullurl?: string; index?: number; pageprops?: { disambiguation?: string } }[] } }
const pages = (raw: string | null) => (raw ? (JSON.parse(raw) as Pages).query?.pages ?? [] : []).filter((p) => !p.missing).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

async function other(get: Get, word: string, lang: string, hop = true): Promise<Entry | undefined> {
  let title = word;
  if (lang === 'tr') {
    const stems = hop ? turkishStems(word) : [word];
    const there = new Set(pages(await get(api('wiktionary', lang, { titles: stems.join('|') }))).map((p) => p.title));
    const s = stems.find((x) => there.has(x));
    if (!s) return undefined;
    title = s;
  }
  const html = pages(await get(api('wiktionary', lang, { prop: 'extracts', titles: title })))[0]?.extract;
  const entry = html ? readEntry(html, title, lang) : undefined;
  const base = lang === 'tr' && entry?.senses.every((x) => x.means.every((m) => /sözcüğünün .*(?:çekimi|hâli|durumu|biçimi)/.test(m))) && entry.senses[0].means[0].match(/(\S+) sözcüğünün/)?.[1];
  if (hop && base && base !== title) return (await other(get, base, lang, false)) ?? entry;
  return entry;
}

async function wikipedia(get: Get, text: string, lang: string, name: boolean): Promise<Article | undefined> {
  const want = { prop: 'extracts|info|pageprops', ppprop: 'disambiguation', exintro: '1', explaintext: '1', inprop: 'url' };
  let hits = pages(await get(api('wikipedia', lang, { ...want, titles: text })));
  // No page of that name, or one that only lists meanings.
  const list = hits[0]?.pageprops?.disambiguation !== undefined;
  if (list || (!hits.length && name)) hits = pages(await get(api('wikipedia', lang, { ...want, generator: 'search', gsrsearch: text, gsrlimit: '4', exlimit: '4' })));
  const p = hits.find((x) => x.extract?.trim() && x.pageprops?.disambiguation === undefined);
  return p && { title: p.title, text: shorten(p.extract!), url: p.fullurl ?? page('wikipedia', lang, p.title) };
}
/** The first sentences, up to about 420 letters. */
export function shorten(text: string, most = 420): string {
  const t = tidy(text.replace(/\(\s*[;,]?\s*\)/g, ''));
  if (t.length <= most) return t;
  const end = Math.max(...[...t.slice(0, most).matchAll(/[\p{Ll}\d)”"][.!?](?=\s+\p{Lu})/gu)].map((m) => m.index + 2), 0);
  return end > most * 0.35 ? t.slice(0, end) : `${t.slice(0, t.lastIndexOf(' ', most))}…`;
}

/** Looks a word or a name up in the Wiktionary and the Wikipedia of the book's language. */
export async function lookUp(get: Get, text: string, lang: string, inSentence = true): Promise<Found> {
  const one = !text.includes(' '), capital = /^\p{Lu}/u.test(text), name = !one || (capital && inSentence);
  const low = text.toLocaleLowerCase(lang);
  const define = async () => {
    const find = (w: string) => (lang === 'en' ? english(get, w) : other(get, w, lang));
    return (await find(low)) ?? (capital && lang !== 'tr' ? find(text) : undefined);
  };
  const [entry, article] = await Promise.allSettled([text.split(' ').length <= 3 ? define() : undefined, wikipedia(get, text, lang, name)]);
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : undefined);
  // Finding nothing only counts when both could be asked.
  if (!ok(entry) && !ok(article)) for (const r of [entry, article]) if (r.status === 'rejected') throw r.reason;
  return { entry: ok(entry), article: ok(article), articleFirst: name };
}
