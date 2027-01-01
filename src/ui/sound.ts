import type { Sound } from '../core/sounds';

const FILES: Record<Sound, string> = {
  rain: new URL('../sounds/rain.opus', import.meta.url).href, fire: new URL('../sounds/fire.opus', import.meta.url).href,
  cafe: new URL('../sounds/cafe.opus', import.meta.url).href, waves: new URL('../sounds/waves.opus', import.meta.url).href,
  wind: new URL('../sounds/wind.opus', import.meta.url).href, noise: new URL('../sounds/noise.opus', import.meta.url).href,
};
let ctx: AudioContext | undefined;
let rest: ReturnType<typeof setTimeout> | undefined;
let wanted: Partial<Record<Sound, number>> = {};
const playing = new Map<Sound, GainNode>();
const loading = new Map<Sound, Promise<AudioBuffer>>();

function load(s: Sound): Promise<AudioBuffer> {
  let job = loading.get(s);
  if (!job) {
    job = fetch(FILES[s]).then((r) => r.arrayBuffer()).then((d) => ctx!.decodeAudioData(d));
    job.catch(() => loading.delete(s));
    loading.set(s, job);
  }
  return job;
}
async function start(s: Sound) {
  const buffer = await load(s);
  if (!wanted[s] || playing.has(s) || !ctx) return;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  // A short recording plays twice, at slightly different speeds, so that its repeats do not stand out.
  const rates = buffer.duration < 28 ? [1, 0.931] : [1];
  for (const rate of rates) {
    const src = ctx.createBufferSource(), part = ctx.createGain();
    src.buffer = buffer; src.loop = true; src.playbackRate.value = rate;
    part.gain.value = 1 / Math.sqrt(rates.length);
    src.connect(part).connect(gain);
    src.start(0, Math.random() * buffer.duration);
  }
  playing.set(s, gain);
  fade();
}
/** Moves every sound towards how loud it should be. */
function fade() {
  if (!ctx) return;
  for (const [s, gain] of playing) {
    const to = wanted[s] ?? 0;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(to, ctx.currentTime, to > gain.gain.value ? 0.7 : 0.5);
  }
}

/** Fades to these sounds. An empty object fades to silence. */
export function playSounds(next: Partial<Record<Sound, number>>) {
  wanted = next;
  const some = Object.values(next).some(Boolean);
  clearTimeout(rest);
  if (some) {
    ctx ??= new AudioContext({ latencyHint: 'playback' });
    void ctx.resume();
    for (const s of Object.keys(next) as Sound[]) if (next[s] && !playing.has(s)) start(s).catch((e) => console.error(e));
  }
  fade();
  // Nothing is worked out while it is silent.
  if (!some && ctx) rest = setTimeout(() => void ctx?.suspend(), 4000);
}
/** For tests: what is heard now. */
export const soundState = () => ({ state: ctx?.state, levels: Object.fromEntries([...playing].map(([s, g]) => [s, Math.round(g.gain.value * 1000) / 1000])) });
(window as unknown as { soundState: typeof soundState }).soundState = soundState;
