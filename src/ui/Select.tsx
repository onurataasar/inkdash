import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { t } from '../text';

export interface Option { value: string; label: string; font?: string; group?: string }

/** A dropdown in the app's own look, used with the mouse or the keyboard. */
export function Select({ label, value, options, set, opened, wide }: {
  label: string; value: string; options: Option[]; set(v: string): void; opened?(): void; wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', time: 0 });
  const current = options.find((o) => o.value === value);

  const show = () => { setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); opened?.(); };
  const pick = (i: number) => { if (options[i]) set(options[i].value); setOpen(false); button.current?.focus(); };
  useLayoutEffect(() => {
    const el = list.current;
    if (!open || !el) return;
    // The list is in the top layer, so a scrolling panel does not cut it off.
    el.showPopover();
    const place = () => {
      const b = button.current!.getBoundingClientRect(), below = innerHeight - b.bottom - 16, above = b.top - 16;
      const up = below < 220 && above > below;
      el.style.minWidth = `${b.width}px`;
      el.style.maxHeight = `${Math.min(420, up ? above : below)}px`;
      el.style.left = `${Math.max(8, Math.min(b.left, innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = up ? '' : `${b.bottom + 6}px`;
      el.style.bottom = up ? `${innerHeight - b.top + 6}px` : '';
    };
    place();
    const shut = (e: Event) => { if (!el.contains(e.target as Node) && !button.current!.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', shut);
    addEventListener('resize', place);
    return () => { removeEventListener('pointerdown', shut); removeEventListener('resize', place); };
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector('[data-at=true]')?.scrollIntoView({ block: 'nearest' }); }, [open, at]);

  return (
    <div className="select" data-wide={wide} onKeyDown={(e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!open) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); show(); }
        return;
      }
      e.stopPropagation();
      if (e.key === 'Tab') { setOpen(false); return; }
      e.preventDefault();
      if (e.key === 'Escape') setOpen(false);
      else if (e.key === 'ArrowDown') setAt(Math.min(options.length - 1, at + 1));
      else if (e.key === 'ArrowUp') setAt(Math.max(0, at - 1));
      else if (e.key === 'Home') setAt(0);
      else if (e.key === 'End') setAt(options.length - 1);
      else if (e.key === 'Enter' || (e.key === ' ' && e.timeStamp - typed.current.time > 700)) pick(at);
      else if (e.key.length === 1) {
        const key = typed.current;
        key.text = (e.timeStamp - key.time > 700 ? '' : key.text) + e.key.toLocaleLowerCase(t.code);
        key.time = e.timeStamp;
        const i = options.findIndex((o) => o.label.toLocaleLowerCase(t.code).startsWith(key.text));
        if (i >= 0) setAt(i);
      }
    }}>
      <button ref={button} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? setOpen(false) : show())}>
        <span style={{ fontFamily: current?.font }}>{current?.label ?? value}</span><Icon name="down" size={18} />
      </button>
      {open && <ul ref={list} popover="manual" role="listbox" aria-label={label} className="options">
        {options.map((o, i) => <li key={o.value} role="presentation">
          {o.group && o.group !== options[i - 1]?.group && <small>{o.group}</small>}
          <button type="button" role="option" tabIndex={-1} aria-selected={o.value === value} data-at={i === at} style={{ fontFamily: o.font }}
            onPointerMove={() => { if (at !== i) setAt(i); }} onClick={() => pick(i)}>{o.label}{o.value === value && <Icon name="check" size={18} />}</button>
        </li>)}
      </ul>}
    </div>
  );
}
