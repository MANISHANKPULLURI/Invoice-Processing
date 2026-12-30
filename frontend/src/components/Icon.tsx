const ICONS: Record<string, { paths: string[]; circles?: Array<[number, number, number]> }> = {
  sheet: {
    paths: ['M4 5h16v14H4z', 'M4 10h16', 'M4 15h16', 'M10 5v14'],
  },
  download: { paths: ['M12 4v12', 'm7 11 5 5 5-5', 'M4 20h16'] },
  upload: { paths: ['M12 16V4', 'm7 9 5-5 5 5', 'M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3'] },
  file: {
    paths: [
      'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
      'M14 3v5h5',
      'M9 13h6',
      'M9 17h6',
    ],
  },
  search: { paths: ['m20 20-4.5-4.5'], circles: [[11, 11, 6]] },
  'list-check': { paths: ['m4 7 2 2 3-3', 'm4 16 2 2 3-3', 'M13 8h7', 'M13 17h7'] },
  shield: { paths: ['M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z', 'm9 12 2 2 4-4'] },
  flag: { paths: ['M5 21V4', 'M5 4h12l-2.5 4L17 12H5'] },
  'user-check': { paths: ['M3 20a7 7 0 0 1 14 0', 'm16 11 2 2 4-4'], circles: [[10, 8, 4]] },
  check: { paths: ['m5 12 5 5 9-10'] },
  pause: { paths: ['M9 5v14', 'M15 5v14'] },
  x: { paths: ['m6 6 12 12', 'm18 6-12 12'] },
  'arrow-right': { paths: ['M5 12h14', 'm13 6 6 6-6 6'] },
  'arrow-left': { paths: ['M19 12H5', 'm11 6-6 6 6 6'] },
  alert: { paths: ['M12 4 2.5 20h19z', 'M12 10v4', 'M12 17.5v.5'] },
  sun: {
    paths: [
      'M12 2v2',
      'M12 20v2',
      'M4.9 4.9l1.4 1.4',
      'M17.7 17.7l1.4 1.4',
      'M2 12h2',
      'M20 12h2',
      'M4.9 19.1l1.4-1.4',
      'M17.7 6.3l1.4-1.4',
    ],
    circles: [[12, 12, 4]],
  },
  moon: { paths: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'] },
  layers: { paths: ['m12 3 9 5-9 5-9-5z', 'm3 13 9 5 9-5'] },
};

/**
 * Draws a simple line icon by name, sized by its parent text size.
 */
export function Icon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const icon = ICONS[name];
  if (!icon) {
    return null;
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {icon.paths.map((d) => (
        <path key={d} d={d} />
      ))}
      {(icon.circles ?? []).map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
      ))}
    </svg>
  );
}
