import { padLabel, type PadButton, type PadKind } from '../core/pad';
import { usePad } from './pad';

const Key = ({ kind, b }: { kind: PadKind; b: PadButton }) => <kbd>{padLabel(kind, b)}</kbd>;
type Row = [buttons: PadButton[] | string, what: string];
const LISTS: Record<'library' | 'fast' | 'page' | 'landed', Row[]> = {
  landed: [[['rt'], 'Hold to keep reading'], [['down'], 'Keep reading'], [['lb', 'rb'], 'Turn the page'], [['left'], 'Save sentence'], [['right'], 'Library']],
  library: [['D-pad', 'Move'], [['down'], 'Choose'], [['lb', 'rb'], 'Switch view'], [['menu'], 'Settings']],
  fast: [[['rt'], 'Hold to read, press harder for faster'], [['down'], 'Play'], ['◂ ▸', 'Word'], [['lb', 'rb'], 'Sentence'], [['up'], 'Pages'], [['right'], 'Library']],
  page: [[['lb', 'rb'], 'Turn the page'], [['up'], 'Read fast'], [['left'], 'Save sentence'], [['view'], 'Contents'], [['right'], 'Library']],
};
/** What the buttons of the connected controller do here, while it is in use. */
export function PadHints({ place }: { place: keyof typeof LISTS }) {
  const pad = usePad();
  if (!pad?.active) return null;
  return <p className="padhints" aria-hidden="true">{LISTS[place].map(([b, what]) => <span key={what}>{typeof b === 'string' ? <kbd>{b}</kbd> : b.map((x) => <Key key={x} kind={pad.kind} b={x} />)}{place === 'fast' && pad.kind === 'nintendo' && b[0] === 'rt' ? 'Hold to read' : what}</span>)}</p>;
}

const BOTH: Row[] = [[['left'], 'Save the sentence'], [['view'], 'Contents and saved'], [['menu'], 'Settings'], [['right'], 'Back']];
const ALL: Record<'fast' | 'page', Row[]> = {
  fast: [[['down'], 'Play or pause'], [['rt'], 'Read while held, harder is faster'], ['◂ ▸', 'One word'], ['▴ ▾', 'Saved speed'], [['lb', 'rb'], 'One sentence'], [['lt'], 'One page back'], [['up'], 'Switch to pages'], ...BOTH],
  page: [[['lb', 'rb'], 'Turn the page'], ['◂ ▸', 'Turn the page'], [['down'], 'Next page'], [['up'], 'Read fast'], ...BOTH],
};
/** The full list for the settings panel. */
export function PadList({ mode }: { mode?: 'fast' | 'page' }) {
  const pad = usePad();
  if (!pad) return null;
  return (
    <><h2>Controller</h2>
      <dl className="padlist">{ALL[mode ?? 'fast'].map(([b, what], i) => <div key={i}><dt>{typeof b === 'string' ? <kbd>{b}</kbd> : b.map((x) => <Key key={x} kind={pad.kind} b={x} />)}</dt><dd>{what}</dd></div>)}</dl>
      {mode !== 'page' && <small className="hint">The right stick, pushed up, sets the pace too.</small>}</>
  );
}
