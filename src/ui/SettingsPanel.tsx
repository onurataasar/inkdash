import { useState } from 'react';
import { DEFAULTS, FONTS, PAGE_SIZE, fontFamily, THEMES, WORD_AREA, type Settings } from '../core/settings';
import { desktop } from '../platform';
import type { Mode, SetSettings } from './App';
import { PadList } from './PadHints';
import { Select, type Option } from './Select';
import { LANGUAGES, t } from '../text';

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
    .map((name): Option => ({ value: `local:${name}`, label: name, font: fontFamily(`local:${name}`), group: t.set.onComputer }));
  return (
    <div className="field"><span>{label}</span>
      <Select wide label={label} value={value} options={[...(first ? [first] : []), ...own, ...rest]} set={set} opened={() => {
        if (installed.length || !window.queryLocalFonts) return;
        void window.queryLocalFonts().then((fonts) => { installed = [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b, t.code)); setLocal(installed); }, () => undefined);
      }} />
    </div>
  );
}
declare global { interface Window { queryLocalFonts?(): Promise<{ family: string }[]> } }

export function SettingsPanel({ settings: s, change, mode, pdf, folder, setFolder }: {
  settings: Settings; change: SetSettings; mode?: Mode; pdf?: boolean; folder?: string | null; setFolder?(path: string | null): void;
}) {
  return (
    <aside className="panel" aria-label={t.settings}>
      {mode && <h2>{mode === 'fast' ? t.set.fast : t.set.pages}</h2>}
      {mode === 'fast' ? <>
        <Pick label={t.read.colour} value={s.highlight} options={[['letter', t.read.oneLetter], ['all', t.read.everyWord]]} set={(highlight) => change({ highlight })} />
        <Range label={t.set.wordSize} value={s.fastScale} min={0.4} max={1.4} step={0.1} show={t.percent(Math.round(s.fastScale * 100))} set={(fastScale) => change({ fastScale })} />
        <div className="field"><span>{t.set.wordPosition}<button className="link" onClick={() => change({ wordX: DEFAULTS.wordX, wordY: DEFAULTS.wordY })}>{t.set.reset}</button></span>
          <small className="hint">{t.set.positionHint}</small></div>
        <Range label={t.set.leftRight} value={s.wordX} min={WORD_AREA.x[0]} max={WORD_AREA.x[1]} step={0.01} show="" set={(wordX) => change({ wordX })} />
        <Range label={t.set.topBottom} value={s.wordY} min={WORD_AREA.y[0]} max={WORD_AREA.y[1]} step={0.01} show="" set={(wordY) => change({ wordY })} />
        <FontPick label={t.set.font} value={s.fastFont} first={{ value: 'display', label: 'Gabarito', font: 'var(--font-display)', group: 'Inkdash' }} set={(fastFont) => change({ fastFont })} />
        <Check label={t.read.keepText} hint={t.set.keepTextHint} value={s.keepText} set={(keepText) => change({ keepText })} />
        <Check label={t.read.showPage} hint={t.set.showPageHint} value={s.showPage} set={(showPage) => change({ showPage })} />
        <Check label={t.set.pauses} hint={t.set.pausesHint} value={s.pauses} set={(pauses) => change({ pauses })} />
        <Check label={t.set.smartPace} hint={t.set.smartPaceHint} value={s.smartPace} set={(smartPace) => change({ smartPace })} />
        <Pick label={t.set.landing} value={s.landing} options={[['page', t.set.landingPage], ['word', t.set.landingWord]]} set={(landing) => change({ landing })} />
        <Check label={t.set.ramp} hint={t.set.rampHint} value={s.ramp} set={(ramp) => change({ ramp })} />
      </> : mode && <>
        {pdf && <Pick label={t.set.pdf} value={s.pdfView} options={[['original', t.set.pdfOriginal], ['text', t.set.pdfText]]} set={(pdfView) => change({ pdfView })} />}
        {(!pdf || s.pdfView === 'text') && <>
          <div className="field line"><span>{t.set.textSize}</span><div className="row">
            <button className="round small" aria-label={t.set.smaller} disabled={s.pageSize <= PAGE_SIZE.min} onClick={() => change({ pageSize: s.pageSize - 1 })}>A</button>
            <output>{s.pageSize}</output>
            <button className="round large" aria-label={t.set.larger} disabled={s.pageSize >= PAGE_SIZE.max} onClick={() => change({ pageSize: s.pageSize + 1 })}>A</button>
          </div></div>
          <Pick label={t.set.pageTurn} value={s.pageTurn} options={[['book', t.set.turnBook], ['off', t.set.turnOff]]} set={(pageTurn) => change({ pageTurn })} />
          <Range label={t.set.lineSpacing} value={s.lineHeight} min={1.25} max={2} step={0.05} show={s.lineHeight.toLocaleString(t.code, { minimumFractionDigits: 2 })} set={(lineHeight) => change({ lineHeight })} />
          <FontPick label={t.set.font} value={s.pageFont} set={(pageFont) => change({ pageFont })} />
          <Pick label={t.set.twoPages} value={s.columns} options={[['auto', t.set.whenWide], ['one', t.set.never]]} set={(columns) => change({ columns })} />
        </>}
      </>}
      {mode && <Check label={t.read.map} hint={t.set.mapHint} value={s.minimap} set={(minimap) => change({ minimap })} />}
      <PadList mode={mode} />
      <h2>{t.set.app}</h2>
      <div className="field"><span>{t.set.theme}</span>
        <div className="themes" role="group" aria-label={t.set.theme}>
          {THEMES.map((id) => <button key={id} aria-pressed={s.theme === id} onClick={() => change({ theme: id })}><i data-theme={id}>A<b>a</b></i>{t.set.themes[id]}</button>)}
        </div>
      </div>
      <div className="field"><span>{t.set.language}</span>
        <Select wide label={t.set.language} value={s.language} set={(language) => change({ language: language as Settings['language'] })}
          options={[{ value: 'auto', label: t.set.sameAsSystem }, ...Object.entries(LANGUAGES).map(([value, l]) => ({ value, label: l.name }))]} />
      </div>
      <Pick label={t.set.openIn} value={s.openIn} options={[['fast', t.set.openFast], ['page', t.set.openPages]]} set={(openIn) => change({ openIn })} />
      {setFolder && <div className="field"><span>{t.set.folder}</span>
        <small className="hint">{folder ? <>{t.set.folderOn[0]}<b>{folder}</b>{t.set.folderOn[1]}</> : t.set.folderHint}</small>
        <div className="row">
          <button className="btn" onClick={() => void desktop.chooseFolder(t.set.pickFolder).then(setFolder)}>{folder ? t.set.change : t.set.choose}</button>
          {folder && <button className="btn" onClick={() => void desktop.clearFolder().then(() => setFolder(null))}>{t.set.stopWatching}</button>}
        </div>
      </div>}
      {desktop.updatesItself && <Check label={t.set.update} hint={t.set.updateHint} value={s.autoUpdate} set={(autoUpdate) => change({ autoUpdate })} />}
    </aside>
  );
}
