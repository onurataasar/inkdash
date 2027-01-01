import { padLabel, type PadButton, type PadKind } from '../core/pad';
import { usePad } from './pad';
import { t } from '../text';

const Key = ({ kind, b }: { kind: PadKind; b: PadButton }) => <kbd>{padLabel(kind, b)}</kbd>;
type Row = [buttons: PadButton[] | string, what: string];
const lists = (): Record<'library' | 'fast' | 'page' | 'landed', Row[]> => ({
  landed: [[['rt'], t.pad.holdOn], [['down'], t.pad.keepReading], [['lb', 'rb'], t.pad.turn], [['left'], t.pad.saveSentence], [['right'], t.library]],
  library: [[t.pad.dpad, t.pad.move], [['down'], t.pad.choose], [['lb', 'rb'], t.pad.switchView], [['menu'], t.settings]],
  fast: [[['rt'], t.pad.holdHarder], [['down'], t.pad.play], ['◂ ▸', t.pad.word], [['lb', 'rb'], t.pad.sentence], [['up'], t.pad.pages], [['right'], t.library]],
  page: [[['lb', 'rb'], t.pad.turn], [['up'], t.readFast], [['left'], t.pad.saveSentence], [['view'], t.pad.contents], [['right'], t.library]],
});
/** What the buttons of the connected controller do here, while it is in use. */
export function PadHints({ place }: { place: 'library' | 'fast' | 'page' | 'landed' }) {
  const pad = usePad();
  if (!pad?.active) return null;
  return <p className="padhints" aria-hidden="true">{lists()[place].map(([b, what]) => <span key={String(b)}>{typeof b === 'string' ? <kbd>{b}</kbd> : b.map((x) => <Key key={x} kind={pad.kind} b={x} />)}{place === 'fast' && pad.kind === 'nintendo' && b[0] === 'rt' ? t.pad.hold : what}</span>)}</p>;
}

const both = (): Row[] => [[['left'], t.pad.saveThe], [['view'], t.pad.contentsSaved], [['menu'], t.settings], [['right'], t.pad.back]];
const all = (): Record<'fast' | 'page', Row[]> => ({
  fast: [[['down'], t.pad.playPause], [['rt'], t.pad.whileHeld], ['◂ ▸', t.pad.oneWord], ['▴ ▾', t.pad.savedSpeed], [['lb', 'rb'], t.pad.oneSentence], [['lt'], t.pad.pageBack], [['up'], t.read.toPages], ...both()],
  page: [[['lb', 'rb'], t.pad.turn], ['◂ ▸', t.pad.turn], [['down'], t.nextPage], [['up'], t.readFast], ...both()],
});
/** The full list for the settings panel. */
export function PadList({ mode }: { mode?: 'fast' | 'page' }) {
  const pad = usePad();
  if (!pad) return null;
  return (
    <><h2>{t.pad.heading}</h2>
      <dl className="padlist">{all()[mode ?? 'fast'].map(([b, what], i) => <div key={i}><dt>{typeof b === 'string' ? <kbd>{b}</kbd> : b.map((x) => <Key key={x} kind={pad.kind} b={x} />)}</dt><dd>{what}</dd></div>)}</dl>
      {mode !== 'page' && <small className="hint">{t.pad.stick}</small>}</>
  );
}
