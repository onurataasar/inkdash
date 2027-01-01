import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { BookContent, Section } from '../core/model';

/** Width and height of an element, kept up to date. */
export function useRoom(ref: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => setRoom((r) => (r.w === el.clientWidth && r.h === el.clientHeight ? r : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return room;
}

/** The screen of a flow in columns on which an element starts. `step` is the width of a screen. */
export const screenOf = (flow: HTMLElement, el: Element, step: number) =>
  Math.floor(((el.getClientRects()[0] ?? el.getBoundingClientRect()).left - flow.getBoundingClientRect().left + 2) / step);

/** First word on or after screen `s`. */
export function firstWord(flow: HTMLElement, s: number, step: number): number | undefined {
  const spans = flow.querySelectorAll<HTMLElement>('[data-w]');
  let lo = 0, hi = spans.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (screenOf(flow, spans[mid], step) < s) lo = mid + 1; else hi = mid;
  }
  return spans[lo] ? Number(spans[lo].dataset.w) : undefined;
}

/** Marks word ranges of a flow with a named CSS highlight. Spaces between the words are included. */
export function useMarks(name: string, flow: RefObject<HTMLElement | null>, section: Section, marks: { first: number; last: number; from?: number; to?: number }[]) {
  useLayoutEffect(() => {
    const box = flow.current;
    if (!box) return;
    const end = section.start + section.words;
    const ranges = marks.flatMap((m) => {
      if (m.last < section.start || m.first >= end) return [];
      const a = box.querySelector(`[data-w="${Math.max(m.first, section.start)}"]`), b = box.querySelector(`[data-w="${Math.min(m.last, end - 1)}"]`);
      if (!a || !b) return [];
      const r = new Range();
      const ta = a.firstChild, tb = b.firstChild;
      if (m.from !== undefined && ta?.nodeType === 3 && m.from <= (ta as Text).length) r.setStart(ta, m.from); else r.setStart(a, 0);
      if (m.to !== undefined && tb?.nodeType === 3 && m.to <= (tb as Text).length) r.setEnd(tb, m.to); else r.setEnd(b, b.childNodes.length);
      return [r];
    });
    CSS.highlights.set(name, new Highlight(...ranges));
    return () => { CSS.highlights.delete(name); };
  });
}

/** First word of every page, for each section measured so far. */
export type Numbers = number[][];
const measured = new Map<string, Numbers>();

/**
 * Counts the pages of the whole book in the background, one section at a
 * time, because page numbers depend on the size of the page and the text.
 * Returns the counts, and the section that should be laid out next.
 */
export function usePageNumbers(key: string, content: BookContent, ready: boolean, busy: RefObject<boolean>) {
  const [, setTick] = useState(0);
  const [probe, setProbe] = useState<number | null>(null);
  const numbers = measured.get(key) ?? [];
  const timer = useRef(0);
  const next = (wait: number) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (busy.current) { next(300); return; }
      requestIdleCallback(() => setProbe(measured.get(key)?.length ?? 0), { timeout: 2000 });
    }, wait);
  };
  useEffect(() => {
    setProbe(null);
    if (!ready) return;
    if (!measured.has(key)) {
      if (measured.size > 12) measured.delete(measured.keys().next().value!);
      measured.set(key, []);
    }
    if (measured.get(key)!.length < content.sections.length) next(900);
    return () => clearTimeout(timer.current);
  }, [key, ready]);
  const report = (index: number, starts: number[]) => {
    const all = measured.get(key);
    if (!all || all.length !== index) return;
    all.push(starts);
    setProbe(null);
    if (all.length < content.sections.length) next(15); else setTick((t) => t + 1);
    if (all.length % 8 === 0) setTick((t) => t + 1);
  };
  return { numbers, probe: probe !== null && probe < content.sections.length ? probe : null, report };
}
/** Number of the first page of a section, or null while that is not known. */
export function firstPage(numbers: Numbers, section: number): number | null {
  if (numbers.length < section) return null;
  let n = 1;
  for (let i = 0; i < section; i++) n += numbers[i].length;
  return n;
}
/** Page of a word, or null while that is not known. */
export function pageOfWord(content: BookContent, numbers: Numbers, section: number, word: number): number | null {
  if (content.pageStarts) return null;
  const first = firstPage(numbers, section), starts = numbers[section];
  if (first === null || !starts) return null;
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1] <= word) i++;
  return first + i;
}
