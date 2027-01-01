import { describe, expect, it } from 'vitest';
import { ContentBuilder, countWords, flattenWords, sectionAt } from '../src/core/model';
import { Pace, chunkEnd, endsSentence, focusIndex, nextSentence, previousSentence, splitAtFocus } from '../src/core/rsvp';
import { withDefaults } from '../src/core/settings';
import { isHeading } from '../src/core/headings';
import { decodeText, paragraphs, parseTxt } from '../src/core/txt';
import { buildPdfContent, pageOf, toLines, type Line } from '../src/core/pdf-text';

const flat = (...blocks: string[]) => {
  const b = new ContentBuilder();
  blocks.forEach((t) => b.add({ k: 'p', t }));
  return flattenWords(b.finish());
};

describe('words', () => {
  it('splits after long dashes', () => expect(flat('yes—but no').text).toEqual(['yes—', 'but', 'no']));
  it('leaves footnote numbers out but keeps the index', () => {
    const b = new ContentBuilder();
    b.add({ k: 'p', t: 'end.12 Next', m: [[4, 6, 's']] });
    expect(flattenWords(b.finish()).text).toEqual(['end.', 'Next']);
  });
  it('splits long chapters and finds the section of a word', () => {
    const b = new ContentBuilder();
    for (let i = 0; i < 100; i++) b.add({ k: 'p', t: 'word '.repeat(100) });
    const c = b.finish();
    expect(c.words).toBe(10000);
    expect(c.sections.length).toBe(3);
    expect(sectionAt(c, 3999)).toBe(0);
    expect(sectionAt(c, 4000)).toBe(1);
    expect(sectionAt(c, 9999)).toBe(2);
  });
});

it('replaces themes of version 0.1', () => {
  expect(withDefaults({ theme: 'sepia' as never, wpm: 450 })).toMatchObject({ theme: 'inkdash', wpm: 450 });
});

describe('fast mode', () => {
  it('puts the focus left of the middle and skips punctuation', () => {
    expect('a'[focusIndex('a')]).toBe('a');
    expect(focusIndex('“Hello')).toBe(2);
    expect(splitAtFocus(['reading'])).toEqual(['re', 'a', 'ding']);
    expect(splitAtFocus(['ışığında']).join('')).toBe('ışığında');
    expect(splitAtFocus(['and', 'the', 'sea'])).toEqual(['and ', 't', 'he sea']);
    expect(splitAtFocus(['a', 'b'])[1]).toMatch(/[ab]/);
  });
  it('never groups across a sentence, clause or paragraph', () => {
    const w = flat('I am here. Now go, please', 'Next one');
    expect(chunkEnd(w, 0, 3)).toBe(3);
    expect(chunkEnd(w, 2, 3)).toBe(3);
    expect(chunkEnd(w, 3, 3)).toBe(5);
    expect(chunkEnd(w, 5, 3)).toBe(6);
    expect(chunkEnd(w, 6, 1)).toBe(7);
  });
  it('knows abbreviations', () => {
    expect(endsSentence('Mr.')).toBe(false);
    expect(endsSentence('end.”')).toBe(true);
  });
  it('keeps the chosen average speed despite the pauses', () => {
    const w = flat('The quick, extraordinarily brown fox jumps. Over it goes!', 'And again: more words.');
    expect(new Pace(w, true).duration(0, w.text.length, 300)).toBeCloseTo(w.text.length * 200);
  });
  it('moves by sentence', () => {
    const w = flat('One two three four five. Six seven. Eight');
    expect(nextSentence(w, 1)).toBe(5);
    expect(previousSentence(w, 4)).toBe(0);
    expect(previousSentence(w, 5)).toBe(0);
  });
});

describe('txt', () => {
  it('reads UTF-8, UTF-16 and older Turkish files', () => {
    expect(decodeText(new TextEncoder().encode('ışık'))).toBe('ışık');
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x31, 0x01]))).toBe('ı');
    const turkish = 'Bir gün çocuk ışığın altında oturup şarkı söylüyordu ve güneş doğuyordu. ';
    const map: Record<string, number> = { ı: 0xfd, ş: 0xfe, ğ: 0xf0, ç: 0xe7, ü: 0xfc, ö: 0xf6 };
    const bytes = new Uint8Array([...turkish.repeat(20)].map((c) => map[c] ?? c.charCodeAt(0)));
    expect(decodeText(bytes)).toBe(turkish.repeat(20));
  });
  it('joins wrapped lines and keeps unwrapped ones', () => {
    expect(paragraphs('one two\nthree\n\nfour')).toEqual(['one two three', 'four']);
    expect(paragraphs(`${'long '.repeat(40)}\n${'line '.repeat(40)}`).length).toBe(2);
  });
  it('recognises headings in English and Turkish', () => {
    for (const h of ['CHAPTER I', 'Chapter 12. The End', 'BÖLÜM 3', '1. BÖLÜM', 'Birinci Bölüm', 'Prologue']) expect(isHeading(h), h).toBe(true);
    for (const h of ['Chapter and verse were quoted.', 'Part of the problem', 'I went home']) expect(isHeading(h), h).toBe(false);
  });
  it('ignores a contents list', () => {
    const b = parseTxt(new TextEncoder().encode('CHAPTER I\n\nCHAPTER II\n\nCHAPTER III\n\nCHAPTER I\n\nText here now.\n\nCHAPTER II\n\nMore text.\n\n'), 'my_book.txt');
    expect(b.title).toBe('my book');
    expect(b.content.toc.length).toBe(2);
  });
});

describe('pdf', () => {
  const line = (text: string, y: number, o: Partial<Line> = {}): Line => ({ text, y, x: 50, right: 400, size: 10, ...o });
  it('joins pieces to lines', () => {
    const item = (str: string, x: number, y: number, width: number) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10 });
    expect(toLines([item('Hel', 0, 100, 15), item('lo', 15, 100, 10), item('you', 30, 100, 15), item('next', 0, 88, 20)]).map((l) => l.text)).toEqual(['Hello you', 'next']);
  });
  it('drops headers and page numbers, mends hyphens and joins across pages', () => {
    const pages = ['red', 'blue', 'green', 'grey'].map((c, i) => [
      line('My Running Title', 700), line(`the ${c} page starts with text that is com-`, 650), line(`plete and then ${c} goes on`, 638),
      line(`to the page after ${c} without an end`, 626), line(String(i + 1), 30),
    ]);
    const c = buildPdfContent(pages, [{ title: 'Two', depth: 0, page: 1 }]);
    const text = c.sections.flatMap((s) => s.blocks.map((b) => b.t)).join('\n');
    expect(text).not.toMatch(/Running/);
    expect(text).toMatch(/complete/);
    expect(c.pageStarts!.length).toBe(4);
    expect(c.toc[0].word).toBe(c.pageStarts![1]);
    expect(pageOf(c, c.pageStarts![2])).toBe(2);
    expect(c.words).toBe(countWords(text));
  });
});
