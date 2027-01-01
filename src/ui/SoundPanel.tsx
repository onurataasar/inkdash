import { useEffect } from 'react';
import type { Settings } from '../core/settings';
import { SOUNDS, levels, pickSound } from '../core/sounds';
import { t } from '../text';
import type { SetSettings } from './App';
import { Icon } from './Icon';
import { playSounds } from './sound';

const IDLE = 10 * 60_000;

/** Plays the chosen sounds while the reader reads, and fades them out otherwise. */
export function useSounds(s: Settings, reading: 'always' | 'awhile' | 'no') {
  const { sounds, soundOn, soundVolume, soundMix } = s;
  useEffect(() => {
    if (!soundOn || reading === 'no') { playSounds({}); return; }
    const on = () => playSounds(document.hidden ? {} : levels(sounds, soundVolume, soundMix));
    on();
    document.addEventListener('visibilitychange', on);
    // Open pages do not show whether anyone is still there.
    let timer: ReturnType<typeof setTimeout> | undefined, asleep = false;
    const stir = () => { clearTimeout(timer); if (asleep) { asleep = false; on(); } timer = setTimeout(() => { asleep = true; playSounds({}); }, IDLE); };
    const signs = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
    if (reading === 'awhile') { stir(); signs.forEach((x) => addEventListener(x, stir, { passive: true })); }
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', on); signs.forEach((x) => removeEventListener(x, stir)); };
  }, [sounds, soundOn, soundVolume, soundMix, reading]);
  useEffect(() => () => playSounds({}), []);
}

const DRAWN = {
  rain: 'M7 15a4 4 0 010-8 5.500 5.500 0 0110.500 1.500A3.300 3.300 0 0117 15M8.500 18l-1 2.500M12.500 18l-1 2.500M16.500 18l-1 2.500',
  fire: 'M12 21c-4 0-6.500-2.600-6.500-6.200 0-3.800 3-5.300 3.500-9.300 2.500 1 4 3.200 4 5.500 1-.6 1.500-1.600 1.600-2.700 2.400 1.900 3.900 4 3.900 6.500 0 3.600-2.500 6.200-6.500 6.200z',
  cafe: 'M5 9h12v6a5 5 0 01-5 5h-2a5 5 0 01-5-5zM17 10.500h1.500a2.500 2.500 0 010 5H17M9 3.500v2M13 3.500v2',
  waves: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0',
  wind: 'M3 9h11a2.700 2.700 0 10-2.600-3.500M3 13h15a2.700 2.700 0 11-2.600 3.500M3 17h7.500a2.200 2.200 0 11-2 3',
  noise: 'M4 11v2M7.200 8v8M10.400 10v4M13.600 5v14M16.800 9v6M20 11v2',
};

export function SoundPanel({ settings: s, change }: { settings: Settings; change: SetSettings }) {
  const slide = (label: string, value: number, set: (v: number) => void, ends?: [string, string]) => (
    <label className="field"><span>{label}</span>
      <input type="range" min={0} max={1} step={0.02} value={value} style={{ '--fill': `${value * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))} />
      {ends && <span className="ends"><small>{ends[0]}</small><small>{ends[1]}</small></span>}
    </label>
  );
  return (
    <aside className="panel sounds" aria-label={t.sound.title}>
      <h2>{t.sound.title}</h2>
      <div className="tiles6" role="group" aria-label={t.sound.title}>
        {SOUNDS.map((x) => <button key={x} aria-pressed={s.soundOn && s.sounds.includes(x)} onClick={() => {
          const sounds = s.soundOn ? pickSound(s.sounds, x) : [x];
          change({ sounds, soundOn: sounds.length > 0 });
        }}><svg viewBox="0 0 24 24" width={28} height={28} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={DRAWN[x]} /></svg>{t.sound.names[x]}</button>)}
      </div>
      {slide(t.sound.volume, s.soundVolume, (soundVolume) => change({ soundVolume }))}
      {s.soundOn && s.sounds.length === 2 && slide(t.sound.mix, s.soundMix, (soundMix) => change({ soundMix }), [t.sound.names[s.sounds[0]], t.sound.names[s.sounds[1]]])}
      {s.soundOn && <button className="btn" onClick={() => change({ soundOn: false })}><Icon name="close" size={18} />{t.sound.off}</button>}
      <p className="hint">{t.sound.hint}</p>
    </aside>
  );
}
