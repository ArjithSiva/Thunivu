import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import {
  HistoryResponseSchema,
  MinutesListResponseSchema,
  VivaSessionSchema,
  type HistoryResponse,
  type MinutesSummaryPublic,
  type VivaSession,
} from '@thunivu/shared';
import { MinutesSummaryCard } from '../components/MinutesSummaryCard.js';
import { PrivateTrendCard } from '../components/PrivateTrendCard.js';
import { Button } from '../components/ui/Button.js';
import { apiRequest, ApiRequestError } from '../lib/api.js';
import { useI18n } from '../lib/i18n.js';

export function HistoryPage() {
  const { t } = useI18n();
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedViva, setExpandedViva] = useState<Record<string, VivaSession>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [minutesItems, setMinutesItems] = useState<MinutesSummaryPublic[]>([]);
  const [deletingMinutesId, setDeletingMinutesId] = useState<string | null>(null);
  const [vivaListRef] = useAutoAnimate<HTMLUListElement>();

  function loadHistory() {
    setLoading(true);
    apiRequest<unknown>('/api/history')
      .then((raw) => setData(HistoryResponseSchema.parse(raw)))
      .catch((err) =>
        setError(
          err instanceof ApiRequestError ? err.message : 'Sign in to view your session history.',
        ),
      )
      .finally(() => setLoading(false));

    apiRequest<unknown>('/api/minutes')
      .then((raw) => setMinutesItems(MinutesListResponseSchema.parse(raw).items))
      .catch(() => undefined);
  }

  async function handleDeleteMinutes(id: string) {
    setDeletingMinutesId(id);
    try {
      await apiRequest(`/api/minutes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setMinutesItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setError('Could not delete that Minutes Box summary.');
    } finally {
      setDeletingMinutesId(null);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function toggleVivaTranscript(sessionId: string) {
    if (expandedViva[sessionId]) {
      setExpandedViva((prev) => {
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
      return;
    }
    try {
      const raw = await apiRequest<unknown>(`/api/viva/sessions/${sessionId}`);
      const detail = VivaSessionSchema.parse(raw);
      setExpandedViva((prev) => ({ ...prev, [sessionId]: detail }));
    } catch {
      setError('Could not load that private viva transcript.');
    }
  }

  async function handleDeleteViva(sessionId: string) {
    setDeletingId(sessionId);
    try {
      await apiRequest(`/api/viva/sessions/${sessionId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setExpandedViva((prev) => {
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              vivaSessions: prev.vivaSessions.filter((v) => v.sessionId !== sessionId),
            }
          : prev,
      );
    } catch {
      setError('Could not delete that viva session. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading your history and badge wall…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">History & Badge Wall</h1>
          <p className="mt-2 text-sm text-ink-muted">{error ?? 'Sign in to view your history.'}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal"
            >
              Sign in
            </Link>
            <Link
              to="/demo"
              className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep"
            >
              Try Demo Session
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <p className="text-xs font-semibold text-teal">Visible only to you · No leaderboards</p>
        <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">History & Badge Wall</h1>
      </div>

      {data.demoNotice && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong>{' '}
          {data.demoNotice.replace(/^Demo response:\s*/i, '')}
        </div>
      )}

      {/* Private Clarity, Structure & Freeze-Reduction Trend */}
      <PrivateTrendCard sessions={data.sessions} vivaSessions={data.vivaSessions} />

      {/* Private Badge Wall */}
      <section aria-labelledby="badge-wall-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="badge-wall-heading" className="text-xl font-bold text-teal-deep">
            Private Badge Wall
          </h2>
          <span className="text-xs text-ink-muted">{data.totalBadges} total received</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.badgeWall.map((badge) => (
            <div
              key={badge.badgeTypeId}
              className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">{badge.label_en}</p>
                <p
                  className="text-xs text-ink-muted"
                  lang="ta"
                  style={{ fontFamily: 'var(--font-tamil)' }}
                >
                  {badge.label_ta}
                </p>
              </div>
              <span
                className={
                  badge.count > 0
                    ? 'inline-flex h-10 min-w-10 items-center justify-center rounded-full bg-amber px-2.5 text-sm font-bold text-on-amber'
                    : 'inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-line bg-paper px-2.5 text-sm font-semibold text-ink-muted'
                }
              >
                {badge.count}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Private AI Viva Sessions */}
      <section aria-labelledby="viva-history-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="viva-history-heading" className="text-xl font-bold text-teal-deep">
            Private AI Viva sessions
          </h2>
          <Link
            to="/viva"
            className="inline-flex min-h-10 items-center rounded-full border border-teal px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
          >
            Start new viva
          </Link>
        </div>

        {data.vivaSessions.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-muted">
            {t('empty.viva')}
          </div>
        ) : (
          <ul ref={vivaListRef} className="space-y-3">
            {data.vivaSessions.map((viva) => {
              const detail = expandedViva[viva.sessionId];
              const confirming = confirmDeleteId === viva.sessionId;
              return (
                <li
                  key={viva.sessionId}
                  className="rounded-2xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-teal-deep">
                          {viva.subjectCode} · {viva.topicTitle}
                        </p>
                        <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink">
                          {viva.mode === 'gentle' ? 'Gentle' : 'Exam'} · Level {viva.difficulty}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Clarity {viva.avgClarity ?? '—'}/5 · Structure {viva.avgStructure ?? '—'}/5 · Confidence{' '}
                        {viva.confidencePre} → {viva.confidencePost ?? '—'}
                        {viva.confidenceDelta !== null && (
                          <span>
                            {' '}
                            ({viva.confidenceDelta >= 0 ? '+' : ''}
                            {viva.confidenceDelta})
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleVivaTranscript(viva.sessionId)}
                        className="inline-flex min-h-10 items-center rounded-full border border-teal px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
                      >
                        {detail ? 'Hide transcript' : 'View transcript'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(confirming ? null : viva.sessionId)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brick/50 px-3.5 text-xs font-semibold text-brick hover:bg-paper"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {confirming && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brick/40 bg-paper px-4 py-3 text-xs">
                      <span className="text-ink">
                        Permanently delete this viva session and its transcript? This cannot be
                        undone.
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="danger"
                          disabled={deletingId === viva.sessionId}
                          onClick={() => void handleDeleteViva(viva.sessionId)}
                        >
                          {deletingId === viva.sessionId ? 'Deleting…' : 'Confirm delete'}
                        </Button>
                      </div>
                    </div>
                  )}

                  {detail && (
                    <div className="mt-3 space-y-2 border-t border-line pt-3">
                      {detail.turns.map((turn) => (
                        <div key={turn.seq} className="rounded-xl border border-line bg-paper p-3 text-xs">
                          <p className="font-semibold text-teal-deep">
                            Q{turn.questionNumber}
                            {turn.isFollowup ? ` (Follow-up ${turn.followupNumber})` : ''}:{' '}
                            {turn.questionText}
                          </p>
                          <p className="mt-1 text-ink">
                            {turn.answerTranscript || 'No spoken or typed answer recorded.'}
                          </p>
                          {turn.feedback && (
                            <p className="mt-1 text-ink-muted">
                              Clarity {turn.feedback.clarityScore}/5 · Structure{' '}
                              {turn.feedback.structureScore}/5 · {turn.sourceLabel}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Minutes Box Summaries (90-day retention, independent per-user copies) */}
      <section aria-labelledby="minutes-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="minutes-heading" className="text-xl font-bold text-teal-deep">
            Minutes Box summaries
          </h2>
          <span className="text-xs text-ink-muted">Kept for 90 days · delete anytime</span>
        </div>
        {minutesItems.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-5 text-xs text-ink-muted">
            No saved Minutes Box summaries yet. Minutes Box is off by default and only creates a
            summary when everyone in a circle consents.
          </div>
        ) : (
          <div className="space-y-3">
            {minutesItems.map((item) => (
              <MinutesSummaryCard
                key={item.id}
                summary={item}
                onDelete={handleDeleteMinutes}
                deleting={deletingMinutesId === item.id}
              />
            ))}
          </div>
        )}
      </section>

      {/* Speaking Circle Session timeline */}
      <section aria-labelledby="timeline-heading" className="space-y-3">
        <h2 id="timeline-heading" className="text-xl font-bold text-teal-deep">
          Past Speaking Circles
        </h2>
        {data.sessions.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center">
            <p className="text-sm text-ink-muted">{t('empty.history')}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Link
                to="/match"
                className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal"
              >
                Start a Speaking Circle
              </Link>
              <Link
                to="/demo"
                className="inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep"
              >
                Try Demo Session
              </Link>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {data.sessions.map((session) => (
              <li
                key={session.sessionId}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-bold text-teal-deep">{session.topic}</p>
                  <p className="text-xs text-ink-muted">
                    Clarity {session.clarityScore ?? '—'}/5 · Structure {session.structureScore ?? '—'}/5 · {session.badgesCount} badges
                  </p>
                </div>
                <Link
                  to={`/feedback/${session.sessionId}`}
                  className="inline-flex min-h-10 items-center rounded-full border border-teal px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
                >
                  Open feedback
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
