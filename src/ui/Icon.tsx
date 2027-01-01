const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', play: 'M7 4L20 12L7 20Z', pause: 'M6 4H10V20H6ZM14 4H18V20H14Z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8', more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  minus: 'M5 12h14', down: 'M6 9l6 6 6-6', check: 'M5 12.500l4.500 4.500L19 7.500',
  stepBack: 'M19 12H5M11 6l-6 6 6 6', stepNext: 'M5 12h14M13 6l6 6-6 6', pageBack: 'M18 5l-7 7 7 7M11 5l-7 7 7 7', pageNext: 'M6 5l7 7-7 7M13 5l7 7-7 7',
  look: 'M5 4h9a3 3 0 013 3v4M5 4v15h6M9 8h4M17.500 19a2.800 2.800 0 100-5.600 2.800 2.800 0 000 5.600zM19.500 18.200l2 2',
  sound: 'M4 10v4h3.500L12 18V6l-4.500 4zM15.500 9.500a3.500 3.500 0 010 5M18 7a7 7 0 010 10',
  text: 'M4 6h16M4 11h16M4 16h10',
  bookmark: 'M7 4h10v16l-5-4-5 4z', quote: 'M5 20h14M8 15l8-10 3 2.500-8 10H8z',
  book: 'M4 5h16v14H4zM12 5v14M15 9h2M15 12h2',
  sliders: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',
  full: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
} as const;
export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  const solid = name === 'play' || name === 'pause';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth={solid ? 0 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The nib play mark. */
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M12 16C42 18 74 33 91 47.5H53.6A8 8 0 0 1 53.6 52.5H91C74 67 42 82 12 84C22 62 22 38 12 16Z" fill="var(--accent)" />
      <circle cx="46" cy="50" r="8" fill="var(--highlight)" />
    </svg>
  );
}
