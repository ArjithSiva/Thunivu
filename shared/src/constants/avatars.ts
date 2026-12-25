export interface AvatarOption {
  id: string;
  label: string;
  glyph: 'circuit' | 'wave' | 'bridge' | 'prism' | 'gear' | 'compass';
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { id: 'circuit', label: 'Circuit', glyph: 'circuit' },
  { id: 'wave', label: 'Wave', glyph: 'wave' },
  { id: 'bridge', label: 'Bridge', glyph: 'bridge' },
  { id: 'prism', label: 'Prism', glyph: 'prism' },
  { id: 'gear', label: 'Gear', glyph: 'gear' },
  { id: 'compass', label: 'Compass', glyph: 'compass' },
] as const;

export const AVATAR_IDS = AVATAR_OPTIONS.map((a) => a.id) as [string, ...string[]];

const PSEUDONYM_PREFIXES = [
  'Circuit',
  'Bridge',
  'Ohm',
  'Vector',
  'Signal',
  'Prism',
  'Flux',
  'Rotor',
  'Logic',
  'Photon',
  'Coil',
  'Node',
] as const;

const PSEUDONYM_SUFFIXES = [
  'Tiger',
  'Wave',
  'Spark',
  'Heron',
  'Falcon',
  'River',
  'Cedar',
  'Kite',
  'Banyan',
  'Comet',
  'Harbor',
  'Lark',
] as const;

export function generatePseudonym(seed?: number): string {
  const r1 = seed !== undefined ? Math.abs(seed) : Math.floor(Math.random() * 10000);
  const r2 = seed !== undefined ? Math.abs(seed * 7 + 3) : Math.floor(Math.random() * 10000);
  const prefix = PSEUDONYM_PREFIXES[r1 % PSEUDONYM_PREFIXES.length] ?? 'Circuit';
  const suffix = PSEUDONYM_SUFFIXES[r2 % PSEUDONYM_SUFFIXES.length] ?? 'Tiger';
  return `${prefix}${suffix}`;
}
