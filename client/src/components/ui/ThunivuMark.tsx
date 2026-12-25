import { cn } from '../../lib/utils.js';

/**
 * Thunivu Brand Mark — Concept B (Circle + 3 Voice Bars):
 * Thick teal/amber Study Circle ring enclosing 3 balanced pill-shaped
 * rounded audio bars (center amber bar tallest) suggesting calm spoken voice.
 * Zero face lines, zero letters — razor sharp down to 16px.
 */
export function ThunivuMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={cn('h-9 w-9 shrink-0', className)}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="12"
        className={inverted ? 'fill-teal' : 'fill-paper'}
      />
      <path
        d="M39.5 29.8 A17 17 0 1 1 24 7"
        className={inverted ? 'stroke-paper' : 'stroke-teal'}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M29.2 7.8 A17 17 0 0 1 40.8 22.8"
        className="stroke-amber"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <rect
        x="14.5"
        y="20"
        width="4.4"
        height="9.5"
        rx="2.2"
        className={inverted ? 'fill-paper' : 'fill-teal'}
      />
      <rect x="21.8" y="14" width="4.4" height="20.5" rx="2.2" className="fill-amber" />
      <rect
        x="29.1"
        y="18.5"
        width="4.4"
        height="12.5"
        rx="2.2"
        className={inverted ? 'fill-paper' : 'fill-teal'}
      />
    </svg>
  );
}
