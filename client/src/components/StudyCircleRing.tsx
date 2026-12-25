interface StudyCircleRingProps {
  topic?: string;
  roundLabel?: string;
  secondsRemaining?: number;
  totalSeconds?: number;
  speakerRoleLabel?: string;
  seatLabelYou?: string;
  seatLabelLeft?: string;
  seatLabelRight?: string;
}

export function StudyCircleRing({
  topic = "Ohm's law",
  roundLabel = 'Round 1 / 3',
  secondsRemaining = 74,
  totalSeconds = 90,
  speakerRoleLabel = 'Explainer turn',
  seatLabelYou = 'You · CircuitTiger',
  seatLabelLeft = 'BridgeWave',
  seatLabelRight = 'OhmSpark',
}: StudyCircleRingProps) {
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, secondsRemaining / totalSeconds));
  const dashOffset = circumference * (1 - ratio);
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = String(secondsRemaining % 60).padStart(2, '0');
  const isLow = secondsRemaining <= 20;

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-2">
        <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
          {topic}
        </span>
        <span className="text-xs font-medium text-ink-muted">{roundLabel}</span>
      </div>

      {/* Extra vertical padding keeps seat labels comfortably clear of the ring arc on 360px screens */}
      <div className="relative mx-auto flex h-72 w-full max-w-[290px] items-center justify-center py-6">
        <svg className="h-52 w-52 -rotate-90 sm:h-56 sm:w-56" viewBox="0 0 200 200" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            className="stroke-line"
            strokeWidth="10"
          />
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            className={isLow ? 'stroke-amber transition-all' : 'stroke-teal transition-all'}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>

        <div className="absolute flex flex-col items-center text-center">
          <span
            className="text-4xl font-bold tabular-nums text-teal-deep"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {minutes}:{seconds}
          </span>
          <span className="mt-0.5 text-xs font-medium text-ink-muted">{speakerRoleLabel}</span>
        </div>

        {/* Top seat — generously spaced above the SVG ring */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.5px] border-teal bg-surface px-3.5 py-1 text-xs font-semibold text-teal-deep">
          {seatLabelYou}
        </div>

        {/* Bottom seats */}
        <div className="absolute bottom-0 left-1 whitespace-nowrap rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-ink">
          {seatLabelLeft}
        </div>
        <div className="absolute bottom-0 right-1 whitespace-nowrap rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-ink">
          {seatLabelRight}
        </div>
      </div>

      <p className="mt-3 text-center text-xs leading-relaxed text-ink-muted">
        The speaker’s ring drains calmly as the timer runs. No scores are shown while you speak.
      </p>
    </div>
  );
}
