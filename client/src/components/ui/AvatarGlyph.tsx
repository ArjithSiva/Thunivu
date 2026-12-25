import { cn } from '../../lib/utils.js';

export function AvatarGlyph({ glyph, className }: { glyph: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={cn('h-7 w-7 text-teal-deep', className)}
      aria-hidden="true"
    >
      {glyph === 'wave' ? (
        <path
          d="M8 26c4-10 8-10 12 0s8 10 12 0 6-6 8-6"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      ) : glyph === 'bridge' ? (
        <>
          <path d="M6 34h36" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M10 34c0-10 6-16 14-16s14 6 14 16"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path d="M18 20v14M30 20v14" stroke="currentColor" strokeWidth="2.2" />
        </>
      ) : glyph === 'prism' ? (
        <path
          d="M24 10L40 36H8L24 10Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
      ) : glyph === 'gear' ? (
        <>
          <circle cx="24" cy="24" r="9" stroke="currentColor" strokeWidth="2.8" />
          <path
            d="M24 8v5M24 35v5M8 24h5M35 24h5M13 13l3.5 3.5M31.5 31.5L35 35M35 13l-3.5 3.5M16.5 31.5L13 35"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      ) : glyph === 'compass' ? (
        <>
          <circle cx="24" cy="24" r="15" stroke="currentColor" strokeWidth="2.6" />
          <path
            d="M29 19l-3 10-10 3 3-10 10-3Z"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="24" cy="24" r="15" stroke="currentColor" strokeWidth="2.6" />
          <path
            d="M11 26h7l3-9 4 14 3-5h9"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
