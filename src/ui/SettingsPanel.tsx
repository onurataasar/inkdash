import { useState } from 'react';
import { DEFAULTS, FONTS, PAGE_SIZE, fontFamily, THEMES, WORD_AREA, type Settings } from '../core/settings';
import { desktop } from '../platform';
import type { Mode, SetSettings } from './App';
import { PadList } from './PadHints';
import { Select, type Option } from './Select';

function Pick<T extends string | number>({ label, value, options, set }: { label: string; value: T; options: [T, string][]; set(v: T): void }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map(([v, name]) => <button key={v} aria-pressed={v === value} onClick={() => set(v)}>{name}</button>)}
      </div>
    </div>
  );
}
function Range({ label, value, min, max, step, show, set }: { label: string; value: number; min: number; max: number; step: number; show: string; set(v: number): void }) {
  return (
    <label className="field"><span>{label}<em>{show}</em></span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
}
function Check({ label, hint, value, set }: { label: string; hint: string; value: boolean; set(v: boolean): void }) {
  return <label className="check"><input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} /><span>{label}<small>{hint}</small></span></label>;
}

/** Fonts that come with the app, and after opening the list, those on this computer. */
let installed: string[] = [];
function FontPick({ label, value, first, set }: { label: string; value: string; first?: Option; set(v: string): void }) {
  const [local, setLocal] = useState(installed);
  const own = FONTS.map(([id, name]): Option => ({ value: id, label: name, font: fontFamily(id), group: 'Inkdash' }));
  const rest = (local.length || !value.startsWith('local:') ? local : [value.slice(6)])
    .map((name): Option => ({ value: `local:${name}`, label: name, font: fontFamily(`local:${name}`), group: 'On this computer' }));
  return (
    <div className="field"><span>{label}</span>
      <Select wide label={label} value={value} options={[...(first ? [first] : []), ...own, ...rest]} set={set} opened={() => {
        if (installed.length || !window.queryLocalFonts) return;
        void window.queryLocalFonts().then((fonts) => { installed = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b)); setLocal(installed); }, () => undefined);
      }} />
    </div>
  );
}
declare global { interface Window { queryLocalFonts?(): Promise<{ family: string }[]> } }

export function SettingsPanel({ settings: s, change, mode, pdf, folder, setFolder }: {
  settings: Settings; change: SetSettings; mode?: Mode; pdf?: boolean; folder?: string | null; setFolder?(path: string | null): void;
}) {
  return (
    <aside className="panel" aria-label="Settings">
      {mode && <h2>{mode === 'fast' ? 'Fast reading' : 'Pages'}</h2>}
      {mode === 'fast' ? <>
        <Pick label="Colour" value={s.highlight} options={[['letter', 'One letter'], ['all', 'Every word']]} set={(highlight) => change({ highlight })} />
        <Range label="Word size" value={s.fastScale} min={0.4} max={1.4} step={0.1} show={`${Math.round(s.fastScale * 100)}%`} set={(fastScale) => change({ fastScale })} />
        <div className="field"><span>Word position<button className="link" onClick={() => change({ wordX: DEFAULTS.wordX, wordY: DEFAULTS.wordY })}>Reset</button></span>
          <small className="hint">Drag the word to move it, or use these.</small></div>
        <Range label="Left to right" value={s.wordX} min={WORD_AREA.x[0]} max={WORD_AREA.x[1]} step={0.01} show="" set={(wordX) => change({ wordX })} />
        <Range label="Top to bottom" value={s.wordY} min={WORD_AREA.y[0]} max={WORD_AREA.y[1]} step={0.01} show="" set={(wordY) => change({ wordY })} />
        <FontPick label="Font" value={s.fastFont} first={{ value: 'display', label: 'Gabarito', font: 'var(--font-display)', group: 'Inkdash' }} set={(fastFont) => change({ fastFont })} />
        <Check label="Keep the text visible" hint="The text around the word stays on screen while it plays." value={s.keepText} set={(keepText) => change({ keepText })} />
        <Check label="Show the page" hint="The book page stays next to the word and follows along." value={s.showPage} set={(showPage) => change({ showPage })} />
        <Check label="Pause at punctuation" hint="Long words and sentence ends stay longer. The average speed stays as set." value={s.pauses} set={(pauses) => change({ pauses })} />
        <Check label="Smart pace" hint="Slower in hard sentences, faster in easy ones. The average speed stays as set." value={s.smartPace} set={(smartPace) => change({ smartPace })} />
        <Pick label="When you pause" value={s.landing} options={[['page', 'Open the page'], ['word', 'Stay on the word']]} set={(landing) => change({ landing })} />
        <Check label="Ease in" hint="Start a little slower each time you press play." value={s.ramp} set={(ramp) => change({ ramp })} />
      </> : mode && <>
        {pdf && <Pick label="PDF pages" value={s.pdfView} options={[['original', 'Original'], ['text', 'Text only']]} set={(pdfView) => change({ pdfView })} />}
        {(!pdf || s.pdfView === 'text') && <>
          <div className="field line"><span>Text size</span><div className="row">
            <button className="round small" aria-label="Smaller text" disabled={s.pageSize <= PAGE_SIZE.min} onClick={() => change({ pageSize: s.pageSize - 1 })}>A</button>
            <output>{s.pageSize}</output>
            <button className="round large" aria-label="Larger text" disabled={s.pageSize >= PAGE_SIZE.max} onClick={() => change({ pageSize: s.pageSize + 1 })}>A</button>
          </div></div>
          <Pick label="Page turn" value={s.pageTurn} options={[['book', 'Book'], ['off', 'Off']]} set={(pageTurn) => change({ pageTurn })} />
          <Range label="Line spacing" value={s.lineHeight} min={1.25} max={2} step={0.05} show={s.lineHeight.toFixed(2)} set={(lineHeight) => change({ lineHeight })} />
          <FontPick label="Font" value={s.pageFont} set={(pageFont) => change({ pageFont })} />
          <Pick label="Two pages" value={s.columns} options={[['auto', 'When wide'], ['one', 'Never']]} set={(columns) => change({ columns })} />
        </>}
      </>}
      {mode && <Check label="Map of the book" hint="The book in miniature at the side. Click or drag on it to move. Press N to show or hide it." value={s.minimap} set={(minimap) => change({ minimap })} />}
      <PadList mode={mode} />
      <h2>App</h2>
      <div className="field"><span>Theme</span>
        <div className="themes" role="group" aria-label="Theme">
          {THEMES.map(([id, name]) => <button key={id} aria-pressed={s.theme === id} onClick={() => change({ theme: id })}><i data-theme={id}>A<b>a</b></i>{name}</button>)}
        </div>
      </div>
      <Pick label="Open books in" value={s.openIn} options={[['fast', 'Fast'], ['page', 'Pages']]} set={(openIn) => change({ openIn })} />
      {setFolder && <div className="field"><span>Watched folder</span>
        <small className="hint">{folder ? <>New books saved in <b>{folder}</b> are added to your library.</> : 'Pick a folder, such as Downloads. EPUB, PDF and TXT files you save there from now on are added to your library.'}</small>
        <div className="row">
          <button className="btn" onClick={() => void desktop.chooseFolder().then(setFolder)}>{folder ? 'Change' : 'Choose folder'}</button>
          {folder && <button className="btn" onClick={() => void desktop.clearFolder().then(() => setFolder(null))}>Stop watching</button>}
        </div>
      </div>}
      <Check label="Update automatically" hint="Checks GitHub for a new version of Inkdash." value={s.autoUpdate} set={(autoUpdate) => change({ autoUpdate })} />
    </aside>
  );
}
