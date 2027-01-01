export const SOUNDS = ['rain', 'fire', 'cafe', 'waves', 'wind', 'noise'] as const;
export type Sound = (typeof SOUNDS)[number];

/** Turns a sound on or off. Two play at most, so a third takes the place of the older one. */
export function pickSound(now: Sound[], s: Sound): Sound[] {
  return now.includes(s) ? now.filter((x) => x !== s) : [...now, s].slice(-2);
}
/** How loud each chosen sound is. `mix` goes from only the first to only the second. */
export function levels(now: Sound[], volume: number, mix: number): Partial<Record<Sound, number>> {
  const v = volume ** 2; // Steps of the slider sound even this way.
  if (now.length < 2) return now[0] ? { [now[0]]: v } : {};
  return { [now[0]]: v * Math.cos((mix * Math.PI) / 2), [now[1]]: v * Math.sin((mix * Math.PI) / 2) };
}
