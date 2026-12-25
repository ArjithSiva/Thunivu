import type { SessionHistoryItem, VivaHistoryItem } from '@thunivu/shared';

interface PrivateTrendCardProps {
  sessions: SessionHistoryItem[];
  vivaSessions: VivaHistoryItem[];
}

function buildPolyline(points: Array<{ x: number; y: number }>): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export function PrivateTrendCard({ sessions, vivaSessions }: PrivateTrendCardProps) {
  // Combine chronological speaking scores from peer circles + AI viva sessions
  const scorePoints = [
    ...sessions.map((s) => ({
      date: s.endedAt,
      clarity: s.clarityScore,
      structure: s.structureScore,
      label: s.subjectCode,
    })),
    ...vivaSessions.map((v) => ({
      date: v.endedAt,
      clarity: v.avgClarity,
      structure: v.avgStructure,
      label: `${v.subjectCode} Viva`,
    })),
  ]
    .filter((p) => p.clarity !== null || p.structure !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8);

  const avgConfidenceLift = (() => {
    const deltas = vivaSessions
      .map((v) => v.confidenceDelta)
      .filter((d): d is number => typeof d === 'number');
    if (deltas.length === 0) return null;
    const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    return Number(avg.toFixed(1));
  })();

  const latestClarity = scorePoints.length > 0 ? scorePoints[scorePoints.length - 1]!.clarity : null;
  const firstClarity = scorePoints.length > 0 ? scorePoints[0]!.clarity : null;
  const clarityChange =
    latestClarity !== null && firstClarity !== null
      ? Number((latestClarity - firstClarity).toFixed(1))
      : null;

  // Calm "Need help" / gentle-mode trend indicator (strictly private, no shaming)
  const gentleCount = vivaSessions.filter((v) => v.mode === 'gentle').length;
  const examCount = vivaSessions.filter((v) => v.mode === 'exam').length;

  const W = 420;
  const H = 148;
  const padL = 28;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xFor = (idx: number, total: number) =>
    total <= 1 ? padL + plotW / 2 : padL + (idx / (total - 1)) * plotW;
  const yFor = (score: number) => padT + plotH - ((Math.max(1, Math.min(5, score)) - 1) / 4) * plotH;

  const clarityPts = scorePoints
    .map((p, i) => (p.clarity !== null ? { x: xFor(i, scorePoints.length), y: yFor(p.clarity) } : null))
    .filter((p): p is { x: number; y: number } => p !== null);

  const structurePts = scorePoints
    .map((p, i) =>
      p.structure !== null ? { x: xFor(i, scorePoints.length), y: yFor(p.structure) } : null,
    )
    .filter((p): p is { x: number; y: number } => p !== null);

  const srSummary =
    scorePoints.length === 0
      ? 'No scored sessions yet. Complete a speaking circle or Dr. Arivu viva to see your private Clarity, Structure, and confidence trend.'
      : `Private trend across ${scorePoints.length} recent session${scorePoints.length === 1 ? '' : 's'}. Latest Clarity ${latestClarity ?? 'not recorded'} out of 5${clarityChange !== null ? ` (${clarityChange >= 0 ? 'up' : 'down'} ${Math.abs(clarityChange)} from first recorded)` : ''}. Average Viva confidence lift: ${avgConfidenceLift !== null ? `${avgConfidenceLift >= 0 ? '+' : ''}${avgConfidenceLift}` : 'none yet'}. Gentle mode sessions: ${gentleCount}, Exam mode sessions: ${examCount}.`;

  return (
    <section
      aria-labelledby="private-trend-heading"
      className="space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-teal">Private self-progress · Zero peer comparison</p>
          <h2 id="private-trend-heading" className="text-xl font-bold text-teal-deep">
            Your Clarity & Confidence Trend
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal" aria-hidden="true" />
            Clarity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber" aria-hidden="true" />
            Structure
          </span>
        </div>
      </div>

      <p className="sr-only">{srSummary}</p>

      {scorePoints.length === 0 ? (
        <div className="rounded-xl border border-line bg-paper p-5 text-xs text-ink-muted">
          Complete a speaking circle or a private Dr. Arivu viva to unlock your personal trend line.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full min-w-[280px] text-ink"
            role="img"
            aria-label="Private Clarity and Structure line chart over recent sessions"
          >
            {[1, 2, 3, 4, 5].map((tick) => {
              const y = yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={y}
                    y2={y}
                    className="stroke-line"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    className="fill-ink-muted"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {structurePts.length > 1 && (
              <polyline
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-amber"
                points={buildPolyline(structurePts)}
              />
            )}
            {clarityPts.length > 1 && (
              <polyline
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-teal"
                points={buildPolyline(clarityPts)}
              />
            )}

            {structurePts.map((pt, idx) => (
              <circle key={`s-${idx}`} cx={pt.x} cy={pt.y} r="3.5" className="fill-amber" />
            ))}
            {clarityPts.map((pt, idx) => (
              <circle key={`c-${idx}`} cx={pt.x} cy={pt.y} r="3.5" className="fill-teal" />
            ))}

            {scorePoints.map((pt, idx) => (
              <text
                key={`lbl-${idx}`}
                x={xFor(idx, scorePoints.length)}
                y={H - 8}
                textAnchor="middle"
                fontSize="9"
                className="fill-ink-muted"
              >
                {pt.label.split(' ')[0]}
              </text>
            ))}
          </svg>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-paper p-3 text-xs">
          <p className="font-medium text-ink-muted">Clarity change</p>
          <p className="mt-0.5 text-lg font-bold text-teal-deep tabular-nums">
            {clarityChange === null ? '—' : `${clarityChange >= 0 ? '+' : ''}${clarityChange}`}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-3 text-xs">
          <p className="font-medium text-ink-muted">Avg Viva confidence lift</p>
          <p className="mt-0.5 text-lg font-bold text-teal-deep tabular-nums">
            {avgConfidenceLift === null
              ? '—'
              : `${avgConfidenceLift >= 0 ? '+' : ''}${avgConfidenceLift}`}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-3 text-xs">
          <p className="font-medium text-ink-muted">“Need help” / Gentle practice</p>
          <p className="mt-0.5 text-sm font-bold text-ink">
            {gentleCount} Gentle · {examCount} Exam
          </p>
          <p className="text-[11px] text-ink-muted">Using hints is a healthy stepping stone.</p>
        </div>
      </div>
    </section>
  );
}
