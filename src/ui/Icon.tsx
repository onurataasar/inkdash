const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', play: 'M8 5.5v13l10.5-6.5z', pause: 'M8 5.5v13M16 5.5v13',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8', more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  rewind: 'M19 6l-7 6 7 6zM11 6l-7 6 7 6z', forward: 'M5 6l7 6-7 6zM13 6l7 6-7 6z', minus: 'M5 12h14',
  full: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
} as const;
export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  const solid = name === 'play' || name === 'rewind' || name === 'forward';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth={name === 'pause' ? 3.5 : name === 'more' || name === 'list' ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
