import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clean, canLookUp, lookUp, type Found } from '../core/lookup';
import { desktop } from '../platform';
import { languageName, t } from '../text';
import { Icon } from './Icon';

export interface Ask { text: string; /** False for a first word of a sentence, which always has a capital. */ inside: boolean; x: number; top: number; bottom: number }

const browse = (text: string) => desktop.openLink(`https://www.google.com/search?q=${encodeURIComponent(text.slice(0, 300))}`);

const translator = (text: string) => desktop.openLink(`https://translate.google.com/?sl=auto&tl=${t.code}&op=translate&text=${encodeURIComponent(text.slice(0, 1500))}`);

/** The reader's selection in the text, once the mouse or the keys are let go. */
export function useSelection(first: (word: number) => boolean): [Ask | null, () => void] {
  const [ask, setAsk] = useState<Ask | null>(null);
  const isFirst = useRef(first);
  isFirst.current = first;
  useEffect(() => {
    let down = false;
    const read = () => {
      const s = getSelection();
      const el = s?.anchorNode?.parentElement?.closest('.flow, .context');
      if (down || !el || !s?.rangeCount) { setAsk(null); return; }
      const range = s.getRangeAt(0), said = s.toString().trim(), parts = range.cloneContents().textContent!.trim().split(/\s+/);
      // The space after a large first letter that is a word, as in "I stuffed", is not shown, so a double click takes both.
      const text = clean(/\s/.test(said) || parts.length !== 2 ? said : parts[1]);
      if (!text) { setAsk(null); return; }
      const r = [...range.getClientRects()].filter((x) => x.width > 1);
      if (!r.length) { setAsk(null); return; }
      const w = range.startContainer.parentElement?.closest<HTMLElement>('[data-w]')?.dataset.w;
      const top = Math.min(...r.map((x) => x.top)), bottom = Math.max(...r.map((x) => x.bottom));
      setAsk({ text, inside: w === undefined || !isFirst.current(Number(w)), x: (r[0].left + r[0].right) / 2, top, bottom });
    };
    const press = (e: PointerEvent) => { down = !(e.target as Element).closest('.picked, .lookup'); };
    const lift = () => { down = false; setTimeout(read); };
    addEventListener('pointerdown', press, true);
    addEventListener('pointerup', lift, true);
    document.addEventListener('selectionchange', read);
    return () => { removeEventListener('pointerdown', press, true); removeEventListener('pointerup', lift, true); document.removeEventListener('selectionchange', read); };
  }, []);
  return [ask, () => { getSelection()?.removeAllRanges(); setAsk(null); }];
}

/** Buttons by the selected text. Nothing is sent before one of them is pressed. */
export function Picked({ ask, lang, look }: { ask: Ask; lang: string; look(): void }) {
  return (
    <div className="picked" style={{ left: Math.max(150, Math.min(innerWidth - 150, ask.x)), top: ask.top > 130 ? ask.top - 54 : ask.bottom + 10 }} onPointerDown={(e) => e.preventDefault()}>
      {canLookUp(ask.text) && <button onClick={look}><Icon name="look" size={18} />{t.look.up}</button>}
      {!canLookUp(ask.text) && lang !== t.code && <button onClick={() => translator(ask.text)}><Icon name="look" size={18} />{t.look.translate}</button>}
      <button onClick={() => browse(ask.text)}><Icon name="search" size={18} />{t.look.web}</button>
    </div>
  );
}

/** A small box with what Wiktionary and Wikipedia say. */
export function Lookup({ ask, lang, close }: { ask: Ask; lang: string; close(): void }) {
  const [found, setFound] = useState<Found | 'failed' | null>(null);
  const [turn, setTurn] = useState(0);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    let gone = false;
    setFound(null);
    lookUp((url) => desktop.lookUp(url), ask.text, lang, t.code, ask.inside).then((f) => { if (!gone) setFound(f); }, (e) => { console.warn(e); if (!gone) setFound('failed'); });
    return () => { gone = true; };
  }, [ask.text, lang, turn]);
  useLayoutEffect(() => { box.current?.focus(); }, []);
  const entry = found && found !== 'failed' && found.entry, article = found && found !== 'failed' && found.article;
  const below = innerHeight - ask.bottom > ask.top;
  // An answer in another language than the app's says so.
  const only = (l: string) => l !== t.code && <p className="hint">{t.look.only(languageName(l))}</p>;
  const parts = [
    entry && <section key="entry"><h3 lang={lang}>{entry.word}</h3>{only(entry.lang)}
      {entry.senses.slice(0, 3).map((s, i) => <div key={i}><small>{(t.look.kinds as Record<string, string>)[s.kind] ?? s.kind}{s.of && <> · <span lang={lang}>{s.of}</span></>}</small><ol>{s.means.slice(0, 3).map((m, n) => <li key={n} lang={entry.lang}>{m}</li>)}</ol></div>)}
      <button className="link" onClick={() => desktop.openLink(entry.url)}>{t.look.more('Wiktionary')}</button></section>,
    article && <section key="article"><h3 lang={article.lang}>{article.title}</h3>{only(article.lang)}<p lang={article.lang}>{article.text}</p>
      <button className="link" onClick={() => desktop.openLink(article.url)}>{t.look.more('Wikipedia')}</button></section>,
  ];
  if (found && found !== 'failed' && found.articleFirst) parts.reverse();
  return (
    <><div className="scrim" onClick={close} />
      <aside ref={box} tabIndex={-1} className="panel footnote lookup" aria-label={t.look.label} aria-live="polite" aria-busy={!found}
        style={{ left: Math.max(16, Math.min(innerWidth - 436, ask.x - 210)), maxHeight: (below ? innerHeight - ask.bottom : ask.top) - 34, ...(below ? { top: ask.bottom + 10 } : { bottom: innerHeight - ask.top + 10 }) }}>
        {!found && <p className="hint">{t.look.busy(ask.text)}</p>}
        {found === 'failed' && <p className="hint">{t.look.failed} <button className="link" onClick={() => setTurn(turn + 1)}>{t.look.again}</button></p>}
        {found && found !== 'failed' && !entry && !article && <p className="hint">{t.look.none(ask.text)}</p>}
        {parts}
        <div className="row"><button className="btn" onClick={() => browse(ask.text)}><Icon name="search" size={18} />{t.look.web}</button>{lang !== t.code && <button className="link" onClick={() => translator(ask.text)}>{t.look.translate}</button>}{(entry || article) && <small>CC BY-SA</small>}</div>
      </aside></>
  );
}
