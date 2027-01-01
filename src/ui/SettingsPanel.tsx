import { ACCENTS, type Settings } from '../core/settings';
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

export function SettingsPanel({ settings: s, change, mode, pdf }: { settings: Settings; change: SetSettings; mode: Mode; pdf: boolean }) {
  const fonts: ['sans' | 'serif', string][] = [['sans', 'Atkinson'], ['serif', 'Literata']];
  return (
    <aside className="panel" aria-label="Reading settings">
      <h2>{mode === 'fast' ? 'Fast reading' : 'Pages'}</h2>
      {mode === 'fast' ? <>
        <Pick label="Coloured part" value={s.highlight} options={[['letter', 'One letter'], ['all', 'Whole words']]} set={(highlight) => change({ highlight })} />
        <Range label="Word size" value={s.fastSize} min={36} max={140} step={4} show={`${s.fastSize}`} set={(fastSize) => change({ fastSize })} />
        <Pick label="Font" value={s.fastFont} options={fonts} set={(fastFont) => change({ fastFont })} />
        <Check label="Pause at punctuation" hint="Long words and sentence ends stay longer. The average speed stays as set." value={s.pauses} set={(pauses) => change({ pauses })} />
        <Check label="Ease in" hint="Start a little slower each time you press play." value={s.ramp} set={(ramp) => change({ ramp })} />
      </> : <>
        {pdf && <Pick label="PDF pages" value={s.pdfView} options={[['original', 'Original'], ['text', 'Text only']]} set={(pdfView) => change({ pdfView })} />}
        {(!pdf || s.pdfView === 'text') && <>
          <Range label="Text size" value={s.pageSize} min={14} max={34} step={1} show={`${s.pageSize}`} set={(pageSize) => change({ pageSize })} />
          <Range label="Line spacing" value={s.lineHeight} min={1.3} max={2} step={0.1} show={s.lineHeight.toFixed(1)} set={(lineHeight) => change({ lineHeight })} />
          <Pick label="Font" value={s.pageFont} options={fonts} set={(pageFont) => change({ pageFont })} />
          <Pick label="Pages side by side" value={s.columns} options={[['auto', 'When wide'], ['one', 'Never']]} set={(columns) => change({ columns })} />
        </>}
      </>}
      <h2>App</h2>
      <Pick label="Background" value={s.theme} options={[['system', 'System'], ['light', 'Light'], ['sepia', 'Sepia'], ['dark', 'Dark']]} set={(theme) => change({ theme })} />
      <div className="field"><span>Colour</span>
        <div className="swatches">{ACCENTS.map((a) => <button key={a} data-accent={a} aria-label={a} title={a} aria-pressed={s.accent === a} onClick={() => change({ accent: a })} />)}</div>
      </div>
      <Pick label="Open books in" value={s.openIn} options={[['fast', 'Fast'], ['page', 'Pages']]} set={(openIn) => change({ openIn })} />
    </aside>
  );
}
