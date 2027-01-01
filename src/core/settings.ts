import type { Language } from '../text';
import type { Sound } from './sounds';

export const THEMES = ['inkdash', 'press', 'marker', 'paper', 'night'] as const;
/** Reading fonts that come with the app. 'serif' and 'sans' are the names version 0.1 saved. */
export const FONTS: readonly [id: string, name: string, family: string][] = [
  ['serif', 'Newsreader', "'Newsreader Variable'"], ['literata', 'Literata', "'Literata Variable'"],
  ['garamond', 'EB Garamond', "'EB Garamond Variable'"], ['lora', 'Lora', "'Lora Variable'"],
  ['sans', 'Atkinson Hyperlegible', "'Atkinson Hyperlegible Next Variable'"], ['inter', 'Inter', "'Inter Variable'"],
  ['lexend', 'Lexend', "'Lexend Variable'"], ['dyslexic', 'OpenDyslexic', "'OpenDyslexic'"],
];
export function fontFamily(font: string): string {
  if (font === 'display') return 'var(--font-display)';
  if (font.startsWith('local:')) return `${JSON.stringify(font.slice(6))}, var(--font-page)`;
  return `${(FONTS.find(([id]) => id === font) ?? FONTS[0])[2]}, serif`;
}

/** Where the word can go, as parts of the reading area's width and height. */
export const WORD_AREA = { x: [0.2, 0.8], y: [0.1, 0.9] } as const;

export interface Settings {
  /** Language of the app, or `auto` for the computer's. */
  language: 'auto' | Language;
  theme: (typeof THEMES)[number];
  openIn: 'fast' | 'page';
  wpm: number;
  chunk: 1 | 2 | 3;
  /** Colour one focus letter, or give every word a colour of its own. */
  highlight: 'letter' | 'all';
  /** Multiplies the word size of the design. */
  fastScale: number;
  /** Where the word is shown in fast mode. */
  wordX: number;
  wordY: number;
  /** Show the book page next to the word in fast mode. */
  showPage: boolean;
  pauses: boolean;
  /** The book in miniature at the side. */
  minimap: boolean;
  ramp: boolean;
  /** Slower in hard sentences and faster in easy ones. */
  smartPace: boolean;
  /** What a pause in fast mode shows: the page with the sentence marked, or the word. */
  landing: 'page' | 'word';
  pageSize: number;
  /** An entry of FONTS, or `local:` and the name of a font on this computer. */
  pageFont: string;
  /** Font of the word in fast mode, in the same form. */
  fastFont: string;
  /** Ambient sounds: one, or a mix of two. They stay chosen while they are off. */
  sounds: Sound[];
  soundOn: boolean;
  soundVolume: number;
  soundMix: number;
  /** Keep the text around the word visible while it plays. */
  keepText: boolean;
  pageTurn: 'book' | 'off';
  lineHeight: number;
  columns: 'auto' | 'one';
  pdfView: 'original' | 'text';
  autoUpdate: boolean;
  /** Books that were finished and then removed from the library. */
  finishedRemoved: number;
  sort: 'recent' | 'added' | 'title' | 'author';
}
export const DEFAULTS: Settings = {
  sounds: [], soundOn: false, soundVolume: 0.6, soundMix: 0.5, language: 'auto', theme: 'inkdash', openIn: 'fast', wpm: 300, chunk: 1, highlight: 'letter', fastScale: 1, wordX: 0.5, wordY: 0.42, showPage: false, autoUpdate: true, finishedRemoved: 0, pauses: true, minimap: true, ramp: true, smartPace: true, landing: 'page',
  pageSize: 21, pageFont: 'serif', fastFont: 'display', keepText: true, pageTurn: 'book', lineHeight: 1.55, columns: 'auto', pdfView: 'original', sort: 'recent',
};
export const PAGE_SIZE = { min: 15, max: 34 };

/** Fills gaps in saved settings. Version 0.1 had other themes, which become the default one. */
export function withDefaults(saved: Partial<Settings>): Settings {
  const s = { ...DEFAULTS, ...saved };
  if (!THEMES.includes(s.theme)) s.theme = DEFAULTS.theme;
  return s;
}
