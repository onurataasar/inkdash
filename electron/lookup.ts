const ALLOWED = /^https:\/\/[a-z]{2,3}\.(?:wikipedia|wiktionary)\.org\/(?:w\/api\.php\?|api\/rest_v1\/page\/definition\/)/;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gets a page of Wikipedia or Wiktionary, and nothing else. Null when it does not exist. */
export async function getLookup(url: unknown, agent: string, get: typeof fetch = fetch): Promise<string | null> {
  if (typeof url !== 'string' || url.length > 3000 || !ALLOWED.test(url)) throw new Error('Bad lookup address');
  for (let turn = 0; ; turn++) {
    const res = await get(url, { headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(12_000) });
    if (res.ok) return res.text();
    if (res.status === 404) return null;
    // Busy: they say how long to wait.
    const pause = Number(res.headers.get('retry-after') ?? 2);
    if (turn > 1 || ![429, 503].includes(res.status) || !(pause <= 6)) throw new Error(`Lookup: ${res.status}`);
    await wait(pause * 1000 + 200);
  }
}
