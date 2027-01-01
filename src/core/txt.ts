import chardet from 'chardet';
import { ContentBuilder, ImportError, countWords, type ParsedBook } from './model';

export function decodeText(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    // Older files: guess the code page, e.g. Windows-1254 for Turkish.
    const guess = chardet.detect(data.subarray(0, 200_000)) ?? 'windows-1252';
    try {
      return new TextDecoder(guess).decode(data);
    } catch {
      return new TextDecoder('windows-1252').decode(data);
    }
  }
}

const NUMBERED = String.raw`(?:\d{1,3}|[ivxlcdm]{1,8}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty(?:[- ]\w+)?|the \w+)`;
const HEADING = new RegExp(
  String.raw`^(?:(?:chapter|part|book|volume|act|scene|letter|stave|bölüm|kısım|kisim|cilt|kapitel|chapitre|capítulo)\s+${NUMBERED}\b.{0,70}` +
  String.raw`|(?:\d{1,3}|[\p{L}]+)\.?\s+(?:bölüm|kısım)\b.{0,60}` +
  String.raw`|(?:prologue|epilogue|preface|foreword|introduction|afterword|önsöz|sonsöz|giriş|prolog|epilog)[.:]?)$`, 'iu');

export function isHeading(line: string): boolean {
  return line.length <= 90 && HEADING.test(line.trim());
}

/** Groups lines to paragraphs, for files wrapped at a fixed width as well. */
export function paragraphs(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n').split('\n');
  const filled = lines.filter((l) => l.trim());
  const blanks = lines.length - filled.length;
  const long = filled.filter((l) => l.length > 100).length;
  const wrapped = filled.length > 0 && long / filled.length < 0.05 && blanks / filled.length > 0.02;
  if (!wrapped) return filled.map((l) => l.trim());

  const out: string[] = [];
  let cur: string[] = [];
  const flush = () => { if (cur.length) out.push(cur.join(' ').replace(/\s+/g, ' ')); cur = []; };
  for (const line of lines) {
    const t = line.trim();
    if (!t) { flush(); continue; }
    if (!cur.length && isHeading(t)) { cur = [t]; flush(); continue; }
    cur.push(t);
  }
  flush();
  return out;
}

export function parseTxt(data: Uint8Array, fileName: string): ParsedBook {
  const text = decodeText(data);
  if (text.slice(0, 4000).includes('\0')) throw new ImportError('This does not look like a text file.');
  const paras = paragraphs(text);
  if (!paras.length) throw new ImportError('This file has no text in it.');

  const b = new ContentBuilder();
  paras.forEach((t, i) => {
    if (/^[*\-–—_=~\s#]+$/.test(t)) { b.add({ k: 'hr', t: '' }); return; }
    if (isHeading(t)) {
      // Headings in a row are a contents list. Only the last one starts a
      // chapter, together with one of another kind above it ("Volume I, Chapter I").
      const next = paras[i + 1], after = paras[i + 2];
      const word = (s: string) => s.split(/\s/)[0].toLowerCase();
      const listed = !next || (isHeading(next) && (word(next) === word(t) || !after || isHeading(after)));
      const last = b.toc.at(-1);
      if (!listed && (!last || b.words > last.word)) { b.breakSection(); b.mark(t); }
      b.add({ k: 'h2', t });
    } else b.add({ k: 'p', t });
  });

  const head = text.slice(0, 3000);
  const field = (name: string) => head.match(new RegExp(`^${name}:[ \\t]*(\\S.*)$`, 'mi'))?.[1].trim();
  const fromName = fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const bracket = head.trimStart().match(/^\[(.+?) by (.+?)(?: \d{4})?\]/);
  const content = b.finish();
  if (countWords(text) === 0) throw new ImportError('This file has no text in it.');
  return {
    title: field('Title') ?? bracket?.[1] ?? fromName,
    author: field('Author') ?? bracket?.[2] ?? '',
    content, assets: [],
  };
}
