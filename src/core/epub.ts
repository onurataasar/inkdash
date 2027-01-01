import JSZip from 'jszip';
import { ContentBuilder, ImportError, type Asset, type Block, type BlockKind, type Link, type Mark, type ParsedBook } from './model';

const FONT_ALGORITHMS = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC'];
const IMAGE_TYPES = /\.(jpe?g|png|gif|webp|svg|avif|bmp)$/i;

const parseXml = (text: string): Document => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return new DOMParser().parseFromString(text, 'text/html');
  return doc;
};
const parsePage = (text: string): Document => {
  const doc = new DOMParser().parseFromString(text, 'application/xhtml+xml');
  // Real books are often not valid XHTML; the HTML parser takes anything.
  if (doc.getElementsByTagName('parsererror').length || !doc.querySelector('body')) {
    return new DOMParser().parseFromString(text.replace(/^<\?xml[^>]*\?>/, '').replace(/<(title|script|style|a|div|p|span)\b([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');
  }
  return doc;
};
const byName = (root: Document | Element, name: string) => [...root.getElementsByTagName('*')].filter((e) => e.localName.toLowerCase() === name);

/** Resolves a link inside the archive to [path, fragment]. */
export function resolvePath(base: string, href: string): [string, string] {
  try {
    const u = new URL(href, `http://e/${base.split('/').map(encodeURIComponent).join('/')}`);
    if (u.host !== 'e') return ['', ''];
    return [decodeURIComponent(u.pathname.slice(1)), decodeURIComponent(u.hash.slice(1))];
  } catch {
    return ['', ''];
  }
}

const BLOCK_TAGS: Record<string, BlockKind> = {
  p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3', li: 'li', blockquote: 'quote', pre: 'pre',
};
const CONTAINERS = new Set(['div', 'section', 'article', 'main', 'body', 'ul', 'ol', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody',
  'tfoot', 'tr', 'caption', 'figure', 'figcaption', 'header', 'footer', 'aside', 'nav', 'address', 'center', 'details', 'summary']);
const SKIP = new Set(['script', 'style', 'head', 'template', 'audio', 'video', 'iframe', 'object', 'rt', 'rp', 'noscript', 'math']);

/** Turns a page's markup to plain blocks. No book markup ever reaches the app's own page. */
export function walkBody(
  body: Element, emit: (b: Block) => void, image: (src: string) => string | undefined, anchor: (id: string) => void,
  link: (href: string) => string | undefined = () => undefined,
) {
  let text = '';
  let marks: Mark[] = [];
  let links: Link[] = [];
  let pending: string[] = [];
  let kind: BlockKind = 'p';
  let pre = false;
  let item: number | undefined, fresh = false;

  const flush = () => {
    const lead = pre ? 0 : text.length - text.trimStart().length;
    const t = pre ? text.replace(/\s+$/, '') : text.trim();
    for (const id of pending) anchor(id);
    pending = [];
    if (t.trim()) {
      const fit = <T,>(list: [number, number, T][]) => list
        .map(([s, e, x]): [number, number, T] => [Math.max(0, s - lead), Math.min(t.length, e - lead), x])
        .filter(([s, e]) => e > s);
      const m: Mark[] = fit(marks), l: Link[] = fit(links);
      if (kind === 'li') fresh = false;
      emit({ k: kind, t, ...(m.length && { m }), ...(l.length && { l }), ...(kind === 'li' && item !== undefined && { n: item }) });
    }
    text = ''; marks = []; links = [];
  };
  const addText = (s: string) => {
    if (pre) { text += s; return; }
    let c = s.replace(/[\s\u00a0]+/g, ' ').replace(/\u00ad/g, '');
    if (c.startsWith(' ') && (text === '' || text.endsWith(' ') || text.endsWith('\n'))) c = c.slice(1);
    text += c;
  };
  const visit = (node: Node) => {
    if (node.nodeType === 3 || node.nodeType === 4) { addText(node.nodeValue ?? ''); return; }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.localName.toLowerCase();
    if (SKIP.has(tag) || el.hasAttribute('hidden')) return;

    const block = BLOCK_TAGS[tag];
    const isBlock = !!block || CONTAINERS.has(tag);
    if (isBlock) flush();
    const id = el.getAttribute('id') ?? (tag === 'a' ? el.getAttribute('name') : null);
    if (id) pending.push(id);

    if (tag === 'br') { text = text.trimEnd() + '\n'; return; }
    if (tag === 'hr') { flush(); emit({ k: 'hr', t: '' }); return; }
    if (tag === 'img' || tag === 'image') {
      const src = el.getAttribute('src') ?? el.getAttribute('xlink:href') ?? el.getAttribute('href');
      const name = src ? image(src) : undefined;
      // A picture in the middle of a line (an ornamental capital) uses its alt text.
      const alt = el.getAttribute('alt') ?? '';
      if (text.trim() || (alt.length === 1 && el.parentElement?.localName === 'p')) { addText(alt.length <= 3 ? alt : ''); return; }
      if (name) { flush(); emit({ k: 'img', t: '', src: name }); }
      return;
    }

    if (tag === 'sup' || tag === 'sub') {
      const small = [...(el.textContent ?? '')].map((c) => (tag === 'sup' ? '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ' : '₀₁₂₃₄₅₆₇₈₉₊₋ₙ')['0123456789+-n'.indexOf(c.replace('−', '-'))] ?? '').join('');
      if (small && small.length === [...(el.textContent ?? '')].length && !el.querySelector('a') && !el.closest('a')) { addText(small); return; }
    }
    const before = { kind, pre, item };
    if (tag === 'li') {
      fresh = true;
      const list = el.parentElement;
      item = list?.localName !== 'ol' ? undefined
        : Number(el.getAttribute('value')) || (Number(list.getAttribute('start')) || 1) + [...list.children].filter((c) => c.localName === 'li').indexOf(el);
    }
    // A paragraph in a list item or a quote takes its look. Only the first one in an item gets the number.
    if (block && !(block === 'p' && (kind === 'quote' || (kind === 'li' && fresh)))) kind = block;
    else if (tag === 'dt') kind = 'h3';
    if (tag === 'pre') pre = true;
    if ((tag === 'td' || tag === 'th') && text.trim()) addText(' · ');
    const from = text.length;
    el.childNodes.forEach(visit);
    const style = tag === 'em' || tag === 'i' || tag === 'cite' || tag === 'dfn' ? 'i'
      : tag === 'strong' || tag === 'b' ? 'b'
      : (tag === 'sup' && (el.querySelector('a') || el.closest('a'))) || /\bnoteref\b/.test(el.getAttribute('epub:type') ?? '') ? 's' : null;
    if (style && text.length > from) marks.push([from, text.length, style]);
    const href = tag === 'a' ? el.getAttribute('href') ?? el.getAttribute('xlink:href') : null;
    const to = href && text.length > from ? link(href) : undefined;
    if (to) links.push([from, text.length, to]);
    if (isBlock) flush();
    kind = before.kind; pre = before.pre; item = before.item;
  };
  visit(body);
  flush();
}

export async function parseEpub(data: Uint8Array, fileName: string): Promise<ParsedBook> {
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(data); } catch { throw new ImportError('This EPUB file is damaged and cannot be opened.'); }
  const lower = new Map(Object.keys(zip.files).map((n) => [n.toLowerCase(), n]));
  const entry = (path: string) => zip.file(path) ?? zip.file(lower.get(path.toLowerCase()) ?? '\0');
  const read = async (path: string) => {
    const e = entry(path);
    if (!e) return undefined;
    const raw = await e.async('uint8array');
    const label = raw[0] === 0xff ? 'utf-16le' : raw[0] === 0xfe ? 'utf-16be'
      : new TextDecoder('latin1').decode(raw.subarray(0, 120)).match(/encoding=["']([\w-]+)["']/)?.[1] ?? 'utf-8';
    try { return new TextDecoder(label).decode(raw); } catch { return new TextDecoder().decode(raw); }
  };

  const encryption = await read('META-INF/encryption.xml');
  if (encryption) {
    const algorithms = byName(parseXml(encryption), 'encrypteddata')
      .map((d) => byName(d, 'encryptionmethod')[0]?.getAttribute('Algorithm') ?? '');
    if (algorithms.some((a) => !FONT_ALGORITHMS.includes(a))) {
      throw new ImportError('This book is copy protected (DRM), so only the store’s own app can open it.');
    }
  }

  const container = await read('META-INF/container.xml');
  const opfPath = (container && byName(parseXml(container), 'rootfile')[0]?.getAttribute('full-path'))
    || Object.keys(zip.files).find((n) => n.endsWith('.opf'));
  const opfText = opfPath && await read(opfPath);
  if (!opfPath || !opfText) throw new ImportError('This EPUB file is damaged: its table of files is missing.');
  const opf = parseXml(opfText);
  const meta = (name: string) => byName(opf, name).map((e) => e.textContent?.trim() ?? '').filter(Boolean);

  interface Item { path: string; type: string; props: string }
  const items = new Map<string, Item>();
  for (const el of byName(opf, 'item')) {
    const [path] = resolvePath(opfPath, el.getAttribute('href') ?? '');
    items.set(el.getAttribute('id') ?? '', { path, type: el.getAttribute('media-type') ?? '', props: el.getAttribute('properties') ?? '' });
  }

  // Images are stored once each, under a name of our own.
  const assetNames = new Map<string, string>();
  const image = (base: string) => (src: string) => {
    const [path] = resolvePath(base, src);
    const ext = path.match(IMAGE_TYPES)?.[1].toLowerCase();
    const real = entry(path)?.name;
    if (!ext || !real) return undefined;
    if (!assetNames.has(real)) assetNames.set(real, `i${assetNames.size}.${ext}`);
    return assetNames.get(real);
  };

  const b = new ContentBuilder();
  const anchors = new Map<string, number>();
  const headings: { title: string; depth: number; word: number }[] = [];
  for (const ref of byName(opf, 'itemref')) {
    const item = items.get(ref.getAttribute('idref') ?? '');
    if (!item || ref.getAttribute('linear') === 'no' || item.props.split(/\s+/).includes('nav')) continue;
    b.breakSection();
    anchors.set(item.path, b.words);
    if (IMAGE_TYPES.test(item.path)) {
      const name = image(item.path)(item.path.split('/').pop()!.split('').map(encodeURIComponent).join(''));
      if (name) b.add({ k: 'img', t: '', src: name });
      continue;
    }
    const text = await read(item.path);
    if (!text) continue;
    const body = parsePage(text).querySelector('body');
    if (!body) continue;
    walkBody(body, (block) => {
      if (block.k === 'h1' || block.k === 'h2') headings.push({ title: block.t, depth: 0, word: b.words });
      b.add(block);
    }, image(item.path), (id) => {
      const key = `${item.path}#${id}`;
      if (!anchors.has(key)) anchors.set(key, b.words);
    }, (href) => {
      if (/^(?:https?|mailto):/i.test(href)) return href;
      const [path, frag] = resolvePath(item.path, href);
      return path ? `${href.startsWith('#') ? '!' : ''}${path}#${frag}` : undefined; // ! for a link in the same file.
    });
  }

  // Contents: EPUB 3 nav first, then the EPUB 2 ncx, then the headings found.
  const addToc = (base: string, href: string | null, title: string, depth: number) => {
    const [path, frag] = resolvePath(base, href ?? '');
    const word = anchors.get(`${path}#${frag}`) ?? anchors.get(path);
    if (word !== undefined && title.trim()) b.toc.push({ title: title.replace(/\s+/g, ' ').trim(), depth, word });
  };
  const nav = [...items.values()].find((i) => i.props.split(/\s+/).includes('nav'));
  const navText = nav && await read(nav.path);
  if (nav && navText) {
    const navs = byName(parsePage(navText), 'nav');
    const list = navs.find((n) => /\btoc\b/.test(n.getAttribute('epub:type') ?? n.getAttribute('role') ?? '')) ?? navs[0];
    const walk = (el: Element, depth: number) => {
      for (const li of el.children) {
        if (li.localName !== 'li') continue;
        const label = [...li.children].find((c) => c.localName === 'a' || c.localName === 'span');
        if (label?.localName === 'a') addToc(nav.path, label.getAttribute('href'), label.textContent ?? '', depth);
        for (const ol of li.children) if (ol.localName === 'ol') walk(ol, depth + 1);
      }
    };
    const ol = list && byName(list, 'ol')[0];
    if (ol) walk(ol, 0);
  }
  if (!b.toc.length) {
    const ncx = [...items.values()].find((i) => i.type === 'application/x-dtbncx+xml');
    const ncxText = ncx && await read(ncx.path);
    if (ncx && ncxText) {
      const walk = (el: Element, depth: number) => {
        for (const p of el.children) {
          if (p.localName.toLowerCase() !== 'navpoint') continue;
          const kids = [...p.children];
          const label = kids.find((c) => c.localName.toLowerCase() === 'navlabel')?.textContent ?? '';
          addToc(ncx.path, kids.find((c) => c.localName === 'content')?.getAttribute('src') ?? null, label, depth);
          walk(p, depth + 1);
        }
      };
      const map = byName(parseXml(ncxText), 'navmap')[0];
      if (map) walk(map, 0);
    }
  }
  if (!b.toc.length) b.toc = headings;
  b.toc.sort((x, y) => x.word - y.word);

  const content = b.finish();
  if (!content.sections.length) throw new ImportError('No readable pages were found in this EPUB.');

  // Links inside the book lead to a word. Notes that are kept out of the text are carried in the link.
  const pages = new Map<string, Document | null>();
  const aside = async (path: string, frag: string) => {
    if (!frag || !entry(path)) return undefined;
    if (!pages.has(path)) pages.set(path, parsePage(await read(path) ?? ''));
    const note = pages.get(path)?.getElementById(frag)?.textContent?.replace(/\s+/g, ' ').trim();
    return note ? `text:${note.slice(0, 2000)}` : undefined;
  };
  for (const s of content.sections) for (const block of s.blocks) {
    if (!block.l) continue;
    const l: Link[] = [];
    for (const [from, end, raw] of block.l) {
      if (typeof raw === 'number' || /^(?:https?|mailto):/i.test(raw)) { l.push([from, end, raw]); continue; }
      const to = raw.replace(/^!/, '');
      const cut = to.lastIndexOf('#'), path = to.slice(0, cut), frag = to.slice(cut + 1);
      const word = anchors.get(to) ?? (await aside(path, frag)) ?? (to === raw ? anchors.get(path) : undefined);
      if (word !== undefined) l.push([from, end, typeof word === 'number' ? Math.min(word, Math.max(0, content.words - 1)) : word]);
    }
    if (l.length) block.l = l; else delete block.l;
  }

  const assets: Asset[] = [];
  for (const [path, name] of assetNames) assets.push({ name, data: await zip.file(path)!.async('uint8array') });

  const coverId = byName(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content');
  const coverItem = [...items.values()].find((i) => i.props.split(/\s+/).includes('cover-image'))
    ?? (coverId ? items.get(coverId) : undefined)
    ?? [...items.entries()].find(([id, i]) => /cover/i.test(id + i.path) && IMAGE_TYPES.test(i.path))?.[1];
  const coverFile = coverItem && IMAGE_TYPES.test(coverItem.path) ? entry(coverItem.path) : null;

  return {
    title: meta('title')[0] ?? fileName.replace(/\.epub$/i, ''),
    author: meta('creator').join(', '),
    lang: meta('language')[0],
    content, assets,
    cover: coverFile ? { name: coverItem!.path, data: await coverFile.async('uint8array') } : undefined,
  };
}
