export const ACCENTS = ['red', 'orange', 'green', 'blue', 'violet'] as const;
export interface Settings {
  openIn: 'fast' | 'page';
  theme: 'system' | 'light' | 'sepia' | 'dark';
  accent: (typeof ACCENTS)[number];
  wpm: number;
  chunk: 1 | 2 | 3;
  highlight: 'letter' | 'all';
  fastSize: number;
  fastFont: 'sans' | 'serif';
  pauses: boolean;
  ramp: boolean;
  pageSize: number;
  pageFont: 'sans' | 'serif';
  lineHeight: number;
  columns: 'auto' | 'one';
  pdfView: 'original' | 'text';
  sort: 'recent' | 'added' | 'title' | 'author';
}
export const DEFAULTS: Settings = {
  openIn: 'fast', theme: 'system', accent: 'red', wpm: 300, chunk: 1, highlight: 'letter', fastSize: 72, fastFont: 'sans',
  pauses: true, ramp: true, pageSize: 19, pageFont: 'serif', lineHeight: 1.6, columns: 'auto', pdfView: 'original', sort: 'recent',
};
