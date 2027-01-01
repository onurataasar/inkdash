import { CONTENT_VERSION, ImportError, type BookContent, type BookMeta, type Asset, type Format, type ParsedBook } from './model';
import { parseEpub } from './epub';
import { gutenbergStart } from './gutenberg';
import { parseTxt } from './txt';

export interface NewBook {
  meta: BookMeta;
  content: BookContent;
  original: Uint8Array;
  assets: Asset[];
  /** JPEG thumbnail. */
  cover?: Uint8Array;
}

export function detectFormat(name: string, data: Uint8Array): Format {
  const head = new TextDecoder('latin1').decode(data.subarray(0, 1024));
  if (head.includes('%PDF-')) return 'pdf';
  if (head.startsWith('PK') && (/\.epub$/i.test(name) || head.includes('application/epub+zip'))) return 'epub';
  if (/\.(epub|pdf)$/i.test(name)) throw new ImportError(`This ${name.slice(-4).replace('.', '').toUpperCase()} file is damaged and cannot be opened.`);
  if (/\.(txt|text|md)$/i.test(name)) return 'txt';
  throw new ImportError('Only EPUB, PDF and TXT files can be added.');
}

export async function bookId(data: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function thumbnail(cover: Asset): Promise<Uint8Array | undefined> {
  const type = /\.svg$/i.test(cover.name) ? 'image/svg+xml' : '';
  const url = URL.createObjectURL(new Blob([cover.data as BlobPart], { type }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 480, h = img.naturalHeight || 720;
    const scale = Math.min(1, 480 / w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readBook(id: string, name: string, data: Uint8Array, progress?: (done: number, total: number) => void): Promise<NewBook> {
  const format = detectFormat(name, data);
  let parsed: ParsedBook;
  if (format === 'pdf') parsed = await (await import('./pdf')).parsePdf(data, name, progress);
  else if (format === 'epub') parsed = await parseEpub(data, name);
  else parsed = parseTxt(data, name);
  const now = Date.now();
  const start = format === 'pdf' ? 0 : gutenbergStart(parsed.content, parsed.title);
  const cover = parsed.cover && await thumbnail(parsed.cover);
  return {
    meta: {
      id, format, title: parsed.title || name, author: parsed.author, lang: parsed.lang,
      words: parsed.content.words, pages: parsed.content.pageStarts?.length,
      cover: cover ? 'cover.jpg' : undefined, addedAt: now, updatedAt: now, position: start, start: start || undefined,
    },
    content: { ...parsed.content, v: CONTENT_VERSION }, original: data, assets: parsed.assets, cover,
  };
}

/**
 * Reads a book of the library again when this version finds more in it, such
 * as links. Places are word numbers, so it only counts when the words match.
 */
export async function readAgain(meta: BookMeta, old: BookContent, original: () => Promise<Uint8Array>): Promise<BookContent | null> {
  if ((old.v ?? 1) >= CONTENT_VERSION) return null;
  let next = old;
  if (meta.format === 'epub') {
    const { content } = await parseEpub(await original(), '');
    if (content.words === old.words) next = content;
  }
  return { ...next, v: CONTENT_VERSION };
}
