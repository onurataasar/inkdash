import { en, type Text } from './en';
import { tr } from './tr';

/** The languages of the app. To add one, copy en.ts, translate it and list it here. */
export const LANGUAGES = { en, tr };
export type Language = keyof typeof LANGUAGES;

/** The app's text in the language that is in use. */
export let t: Text = en;

/** `auto` follows the computer, with English when its language is not here yet. */
export function setLanguage(choice: Language | 'auto', system: readonly string[] = navigator.languages) {
  const code = choice !== 'auto' ? choice : system.map((l) => l.toLowerCase().split('-')[0]).find((l) => l in LANGUAGES);
  t = LANGUAGES[code as Language] ?? en;
}

export const number = (n: number) => n.toLocaleString(t.code);
/** The name of a book's language, from its code. */
export function languageName(code: string): string {
  try { return new Intl.DisplayNames(t.code, { type: 'language' }).of(code) ?? code; } catch { return code; }
}
