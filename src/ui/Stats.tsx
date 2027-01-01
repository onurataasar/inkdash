import { useEffect, useState } from 'react';
import { formatMinutes } from '../core/rsvp';
import { summarize, type Reading } from '../core/stats';
import { store } from '../platform';

const number = (n: number) => n.toLocaleString('en');
const long = (d: Date) => d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' });
const short = (d: Date) => d.toLocaleDateString('en', { day: 'numeric', month: 'short' });

/** Rounds up to 1, 2, 2.5 or 5 times a power of ten, for the axis. */
function ceiling(n: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(n, 100)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= n)!;
}

export function Stats({ finished }: { finished: number }) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => { void store.reading().then(setReading); }, []);
  if (!reading) return null;
  const s = summarize(reading);
  if (!s.words) return <p className="none">Your reading shows up here after your first session.</p>;

  const top = ceiling(Math.max(...s.days.map((d) => d.words)));
  const day = over === null ? null : s.days[over];
  return (
    <div className="stats">
      <dl className="tiles">
        <div><dt>Day streak</dt><dd>{s.streak}</dd><small>Longest: {s.best} {s.best === 1 ? 'day' : 'days'}</small></div>
        <div><dt>Words read</dt><dd>{number(s.words)}</dd><small>{finished} {finished === 1 ? 'book' : 'books'} finished</small></div>
        <div><dt>Average speed</dt><dd>{s.wpm}</dd><small>words a minute</small></div>
        <div><dt>Time read</dt><dd>{s.ms < 60000 ? '1 min' : formatMinutes(s.ms / 60000)}</dd><small>{number(s.days.at(-1)!.words)} words today</small></div>
      </dl>
      <h3>Words a day, last 30 days</h3>
      <div className="chart" aria-hidden="true" onPointerLeave={() => setOver(null)}>
        {[1, 0.5].map((f) => <span key={f} className="rule" style={{ bottom: `${f * 100}%` }}>{number(top * f)}</span>)}
        <div className="bars">
          {s.days.map((d, i) => (
            <div key={i} onPointerEnter={() => setOver(i)} data-over={over === i}>
              <i style={{ height: d.words ? `max(3px, ${(d.words / top) * 100}%)` : 0 }} />
              {(s.days.length - 1 - i) % 7 === 0 && <small>{i === s.days.length - 1 ? 'Today' : short(d.date)}</small>}
            </div>
          ))}
        </div>
        {day && <div className="tip" style={{ left: `clamp(120px, ${((over! + 0.5) / s.days.length) * 100}%, calc(100% - 120px))` }}>
          <strong>{number(day.words)} words</strong>{long(day.date)}{day.ms > 0 && <>, {formatMinutes(day.ms / 60000)}</>}
        </div>}
      </div>
      <table className="unseen">
        <caption>Words read on each of the last 30 days</caption>
        <tbody>{s.days.map((d, i) => <tr key={i}><th scope="row">{long(d.date)}</th><td>{d.words}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
