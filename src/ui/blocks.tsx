import { memo, useEffect, useState, type ReactNode } from 'react';
import { wordSpans, type Block, type Mark } from '../core/model';
import { store } from '../platform';

const MIME: Record<string, string> = { svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp' };

/** Pictures of the open book, kept until another book is opened. */
let owner = '';
const made = new Map<string, { url?: string; job: Promise<string | undefined> }>();
function picture(id: string, name: string) {
  if (owner !== id) {
    for (const p of made.values()) if (p.url) URL.revokeObjectURL(p.url);
    made.clear();
    owner = id;
  }
  let p = made.get(name);
  if (!p) {
    const entry: { url?: string; job: Promise<string | undefined> } = { job: Promise.resolve(undefined) };
    entry.job = store.asset(id, name).then(async (d) => {
      const url = URL.createObjectURL(new Blob([d as BlobPart], { type: MIME[name.split('.').pop()!] }));
      if (made.get(name) !== entry) { URL.revokeObjectURL(url); return undefined; }
      entry.url = url;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => undefined);
      return url;
    }).catch(() => undefined);
    made.set(name, entry);
    p = entry;
  }
  return p;
}
/** Loads pictures ahead, so that pages with them can be laid out at once. */
export const pictures = (id: string, names: string[]) => Promise.all(names.map((n) => picture(id, n).job));

export function Picture({ id, name, ready }: { id: string; name: string; ready(): void }) {
  const [url, setUrl] = useState(() => picture(id, name).url);
  useEffect(() => {
    let gone = false;
    void picture(id, name).job.then((u) => { if (!gone) setUrl(u); });
    return () => { gone = true; };
  }, [id, name]);
  return <figure>{url && <img src={url} alt="" title="Click to enlarge" onLoad={ready} draggable={false} />}</figure>;
}

/** Renders part of a block's text with its italic, bold and note marks. */
function styled(text: string, from: number, to: number, marks: Mark[] | undefined): ReactNode {
  const hits = marks?.filter((m) => m[0] < to && m[1] > from);
  if (!hits?.length) return text.slice(from, to);
  const cuts = [...new Set([from, to, ...hits.flatMap((m) => [Math.max(from, m[0]), Math.min(to, m[1])])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((c, i) => {
    const cls = hits.filter((m) => m[0] <= c && m[1] >= cuts[i + 1]).map((m) => `m-${m[2]}`).join(' ');
    return <span key={c} className={cls || undefined}>{text.slice(c, cuts[i + 1])}</span>;
  });
}

const TAG = { p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote', li: 'p', pre: 'pre', img: 'div', hr: 'hr' } as const;

/** One block with each word in a span that carries its word index. */
export const BlockView = memo(function BlockView({ block, start, id, ready, from, to, cls }: {
  block: Block; start: number; id?: string; ready?(): void; from?: number; to?: number; cls?: string;
}) {
  if (block.k === 'hr') return <hr />;
  if (block.k === 'img') return id && block.src ? <Picture id={id} name={block.src} ready={ready ?? (() => undefined)} /> : null;
  const Tag = TAG[block.k];
  const out: ReactNode[] = [];
  let at = 0;
  const spans = wordSpans(block.t);
  const inside = (n: number) => from !== undefined && n >= from && n < to!;
  spans.forEach((w, i) => {
    const n = start + i;
    // Between two highlighted words the space is highlighted as well.
    const gap = inside(n) && inside(n + 1) && spans[i + 1] ? block.t.slice(w.end, spans[i + 1].start) : '';
    if (w.start > at) out.push(block.t.slice(at, w.start));
    out.push(<span key={n} data-w={n} className={inside(n) ? 'here' : undefined}>{styled(block.t, w.start, w.end, block.m)}{gap}</span>);
    at = w.end + gap.length;
  });
  return <Tag className={block.k === 'li' ? 'li' : cls} data-n={block.n}>{out}</Tag>;
});
