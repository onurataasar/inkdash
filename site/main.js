// The demo follows the app's fast mode, see src/core/rsvp.ts: the same pauses, focus letter and word groups.
{
  const $ = (id) => document.getElementById(id);
  const player = $('player'), text = $('text'), word = player.querySelector('.word');
  const words = text.textContent.trim().split(/\s+/);
  const RAMP = [2, 1.7, 1.45, 1.3, 1.15]; // the first words last longer, so the eye can settle
  let at = 0, count = 1, wpm = 300, colour = player.dataset.colour, timer = 0, shown = 0;

  text.textContent = '';
  const spans = words.map((w, i) => {
    const s = document.createElement('span');
    s.textContent = w;
    s.onclick = () => go(i);
    text.append(s, ' ');
    return s;
  });

  const letters = (w) => w.replace(/[^\p{L}\p{N}]/gu, '').length;
  const ends = (w) => /[.!?]$/.test(w);
  const weight = (w) => 1 + Math.min(Math.max(0.1 * (letters(w) - 7), 0), 0.9) + (ends(w) ? 1.1 : /[,;:]$/.test(w) ? 0.5 : 0);
  const average = words.reduce((sum, w) => sum + weight(w), 0) / words.length;

  /** One past the last word of the group that starts at i. Groups stop at punctuation. */
  function groupEnd(i) {
    let end = i + 1;
    while (end < words.length && end - i < count && !/[.!?,;:]$/.test(words[end - 1]) && words.slice(i, end + 1).join(' ').length <= 22) end++;
    return end;
  }
  function focus(t, single) {
    if (!single) {
      const mid = Math.floor(t.length * 0.45);
      for (let d = 0; d < t.length; d++) for (const i of [mid + d, mid - d]) if (/[\p{L}\p{N}]/u.test(t[i] ?? '')) return i;
    }
    const n = letters(t);
    return n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4;
  }
  function part(tag, t, tone) {
    const el = document.createElement(tag);
    el.textContent = t;
    if (tone !== undefined) el.dataset.tone = tone;
    return el;
  }

  function draw() {
    const end = groupEnd(at), group = words.slice(at, end), t = group.join(' ');
    spans.forEach((s, i) => s.classList.toggle('here', i >= at && i < end));
    word.dataset.n = count;
    word.style.fontSize = '';
    word.style.marginLeft = '0';
    const room = word.parentElement.clientWidth;
    const shrink = (by) => { if (by < 1) word.style.fontSize = Math.floor(parseFloat(getComputedStyle(word).fontSize) * by) + 'px'; };
    if (colour === 'letter') {
      const f = focus(t, group.length === 1);
      word.replaceChildren(part('span', t.slice(0, f)), part('b', t[f]), part('span', t.slice(f + 1)));
      const widths = () => [...word.children].map((c) => c.getBoundingClientRect().width);
      let [l, m, r] = widths();
      shrink(room / 2 / (Math.max(l, r) + m / 2));
      [l, m] = widths();
      word.style.marginLeft = room / 2 - l - m / 2 + 'px';
    } else {
      word.replaceChildren(...group.map((w, i) => part('span', (i ? ' ' : '') + w, (at + i) % 3)));
      shrink(room / word.getBoundingClientRect().width);
      word.style.marginLeft = (room - word.getBoundingClientRect().width) / 2 + 'px';
    }
  }

  function tick() {
    const end = groupEnd(at);
    const time = (60000 / wpm / average) * words.slice(at, end).reduce((sum, w) => sum + weight(w), 0) * (RAMP[shown++] ?? 1);
    timer = setTimeout(() => {
      if (end >= words.length) return stop();
      at = end;
      draw();
      tick();
    }, time);
  }
  function label(playing) {
    player.classList.toggle('playing', playing);
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  function stop() { clearTimeout(timer); timer = 0; label(false); }
  function play() {
    if (groupEnd(at) >= words.length) at = 0;
    shown = 0;
    label(true);
    draw();
    tick();
  }
  function go(i) {
    at = i;
    draw();
    if (timer) { clearTimeout(timer); shown = 0; tick(); }
  }
  const starts = words.map((_, i) => i).filter((i) => !i || ends(words[i - 1]));

  $('play').onclick = () => (timer ? stop() : play());
  $('back').onclick = () => go(starts.findLast((i) => i < at - 2) ?? 0);
  $('next').onclick = () => go(starts.find((i) => i > at) ?? at);
  const speed = (by) => { wpm = Math.min(1000, Math.max(100, wpm + by)); $('wpm').textContent = wpm; };
  $('slower').onclick = () => speed(-25);
  $('faster').onclick = () => speed(25);

  /** Makes one button of a group the pressed one. */
  function choose(buttons, pick) {
    for (const b of buttons) b.onclick = () => { for (const x of buttons) x.setAttribute('aria-pressed', x === b); pick(b.dataset); };
  }
  choose(player.querySelectorAll('button[data-n]'), (d) => { count = Number(d.n); go(at); });
  choose(player.querySelectorAll('button[data-colour]'), (d) => { colour = d.colour; draw(); });
  choose(document.querySelectorAll('button[data-set]'), ({ set }) => {
    document.documentElement.dataset.theme = set;
    $('book').src = `img/pages-${set}.webp`;
    $('small').srcset = `img/page-${set}.webp`;
  });

  let width = 0;
  new ResizeObserver(([e]) => { if (e.contentRect.width !== width) { width = e.contentRect.width; draw(); } }).observe(word.parentElement);
  document.fonts.ready.then(draw);
}
