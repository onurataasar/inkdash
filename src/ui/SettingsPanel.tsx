import { DEFAULTS, PAGE_SIZE, THEMES, WORD_AREA, type Settings } from '../core/settings';
import { desktop } from '../platform';
import type { Mode, SetSettings } from './App';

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
        <Check label="Show the page" hint="The book page stays next to the word and follows along." value={s.showPage} set={(showPage) => change({ showPage })} />
        <Check label="Pause at punctuation" hint="Long words and sentence ends stay longer. The average speed stays as set." value={s.pauses} set={(pauses) => change({ pauses })} />
        <Check label="Ease in" hint="Start a little slower each time you press play." value={s.ramp} set={(ramp) => change({ ramp })} />
      </> : mode && <>
        {pdf && <Pick label="PDF pages" value={s.pdfView} options={[['original', 'Original'], ['text', 'Text only']]} set={(pdfView) => change({ pdfView })} />}
        {(!pdf || s.pdfView === 'text') && <>
          <Range label="Text size" value={s.pageSize} {...PAGE_SIZE} step={1} show={`${s.pageSize}`} set={(pageSize) => change({ pageSize })} />
          <Range label="Line spacing" value={s.lineHeight} min={1.25} max={2} step={0.05} show={s.lineHeight.toFixed(2)} set={(lineHeight) => change({ lineHeight })} />
          <Pick label="Font" value={s.pageFont} options={[['serif', 'Newsreader'], ['sans', 'Atkinson']]} set={(pageFont) => change({ pageFont })} />
          <Pick label="Two pages" value={s.columns} options={[['auto', 'When wide'], ['one', 'Never']]} set={(columns) => change({ columns })} />
        </>}
      </>}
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
