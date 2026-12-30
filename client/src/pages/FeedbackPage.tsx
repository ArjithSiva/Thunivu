import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Mic, Square } from 'lucide-react';
import {
  MinutesSummaryPublicSchema,
  OwnTranscriptResponseSchema,
  SayItAgainResultSchema,
  SessionFeedbackResponseSchema,
  SttResponseSchema,
  type MinutesSummaryPublic,
  type SayItAgainResult,
  type SessionFeedbackResponse,
} from '@thunivu/shared';
import { MinutesSummaryCard } from '../components/MinutesSummaryCard.js';
import { SaveToWordBankButton } from '../components/SaveToWordBankButton.js';
import { Button } from '../components/ui/Button.js';
import { Select } from '../components/ui/Select.js';
import { apiRequest, ApiRequestError, ensureCsrfToken } from '../lib/api.js';
import { registerObjectUrl, revokeObjectUrl } from '../lib/blobRegistry.js';

export function FeedbackPage() {
  const { sessionId = '' } = useParams();
  const [data, setData] = useState<SessionFeedbackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTurnIdx, setSelectedTurnIdx] = useState(0);
  const [revisedText, setRevisedText] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [retryResult, setRetryResult] = useState<SayItAgainResult | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [partnerPseudo, setPartnerPseudo] = useState('');
  const [partnerStatus, setPartnerStatus] = useState<string | null>(null);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [minutesSummary, setMinutesSummary] = useState<MinutesSummaryPublic | null>(null);
  const [minutesPending, setMinutesPending] = useState(false);
  const [minutesNotice, setMinutesNotice] = useState<string | null>(null);
  const [deletingMinutes, setDeletingMinutes] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [listRef] = useAutoAnimate<HTMLUListElement>();

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setLocalAudioUrl((prev) => {
        revokeObjectUrl(prev);
        return null;
      });
    };
  }, []);

  async function toggleSayItAgainRecording() {
    setRetryError(null);
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRetryError('Microphone recording is unavailable in this browser. Type your retry instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setLocalAudioUrl((prev) => {
          revokeObjectUrl(prev);
          return registerObjectUrl(blob);
        });
        setTranscribing(true);
        try {
          const csrf = await ensureCsrfToken();
          const form = new FormData();
          form.append('audio', blob, 'say-it-again.webm');
          const res = await fetch('/api/stt/english', {
            method: 'POST',
            credentials: 'include',
            headers: { 'x-csrf-token': csrf },
            body: form,
          });
          const json: unknown = await res.json();
          const parsed = SttResponseSchema.parse(json);
          setRevisedText((prev) => (prev ? `${prev} ${parsed.text}` : parsed.text));
        } catch {
          setRetryError('Could not transcribe your audio. Edit or type your sentence below.');
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setRetryError('Microphone permission denied. Type your improved sentence below instead.');
    }
  }

  useEffect(() => {
    if (!sessionId) return;
    apiRequest<unknown>(`/api/sessions/${sessionId}/feedback`)
      .then((raw) => setData(SessionFeedbackResponseSchema.parse(raw)))
      .catch((err) =>
        setError(err instanceof ApiRequestError ? err.message : 'Unable to load session feedback.'),
      )
      .finally(() => setLoading(false));

    // Smooth idempotent Minutes Box finalize / lookup (handles concurrent 202 gracefully).
    let cancelled = false;
    let retryTimer: number | null = null;
    const abortController = new AbortController();
    const MAX_FINALIZE_ATTEMPTS = 7;
    const RETRY_DELAY_MS = 2500;
    async function resolveMinutes(attempt = 0) {
      try {
        const csrf = await ensureCsrfToken();
        if (cancelled) return;
        const res = await fetch(
          `/api/minutes/rooms/${encodeURIComponent(sessionId)}/finalize`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { 'x-csrf-token': csrf },
            signal: abortController.signal,
          },
        );
        if (cancelled) return;
        if (res.status === 202) {
          const pendingJson = (await res.json().catch(() => ({}))) as {
            status?: string;
            message?: string;
          };
          if (pendingJson.status === 'room_still_active') {
            setMinutesPending(false);
            setMinutesNotice(
              pendingJson.message ??
                'Your summary will appear in History once the circle finishes.',
            );
            return;
          }
          if (attempt + 1 < MAX_FINALIZE_ATTEMPTS) {
            setMinutesPending(true);
            setMinutesNotice(null);
            retryTimer = window.setTimeout(() => void resolveMinutes(attempt + 1), RETRY_DELAY_MS);
            return;
          }
          setMinutesPending(false);
          setMinutesNotice(
            'Your summary is still being prepared — check History in a moment.',
          );
          return;
        }
        setMinutesPending(false);
        setMinutesNotice(null);
        if (!res.ok) return; // 409 NO_MINUTES_DATA when Minutes Box was not used
        const json = (await res.json()) as { summary?: unknown };
        if (json.summary) {
          const parsed = MinutesSummaryPublicSchema.safeParse(json.summary);
          if (parsed.success) setMinutesSummary(parsed.data);
        }
      } catch {
        if (!cancelled) setMinutesPending(false);
      }
    }
    void resolveMinutes(0);
    return () => {
      cancelled = true;
      abortController.abort();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [sessionId]);

  async function handleDeleteMinutes(id: string) {
    setDeletingMinutes(true);
    try {
      await apiRequest(`/api/minutes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setMinutesSummary(null);
    } catch {
      setError('Could not delete that Minutes Box summary.');
    } finally {
      setDeletingMinutes(false);
    }
  }

  async function handleDownloadTranscript() {
    if (!sessionId) return;
    const raw = await apiRequest<unknown>(`/api/sessions/${sessionId}/transcript`);
    const parsed = OwnTranscriptResponseSchema.parse(raw);
    const lines = parsed.turns.map(
      (t) => `[Round ${t.roundNumber} · ${t.role}] ${t.text}`,
    );
    const blob = new Blob([lines.join('\n\n') || 'No turns recorded.'], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thunivu-my-transcript-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSayItAgain(event: FormEvent) {
    event.preventDefault();
    if (!sessionId || revisedText.trim().length < 5) return;
    setRetryError(null);
    setRetrying(true);
    try {
      const turn = data?.ownTurns[selectedTurnIdx];
      const raw = await apiRequest<unknown>(`/api/sessions/${sessionId}/say-it-again`, {
        method: 'POST',
        body: {
          turnIndex: selectedTurnIdx,
          role: turn?.role === 'summarizer' ? 'summarizer' : 'explainer',
          revisedText: revisedText.trim(),
        },
      });
      setRetryResult(SayItAgainResultSchema.parse(raw));
    } catch (err) {
      setRetryError(err instanceof ApiRequestError ? err.message : 'Could not evaluate retry.');
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading your private feedback…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-brick/40 bg-surface p-6 text-center">
          <p className="text-sm font-semibold text-brick">{error ?? 'Feedback unavailable.'}</p>
          <Link
            to="/history"
            className="mt-4 inline-flex min-h-11 items-center rounded-full border border-teal px-5 text-xs font-semibold text-teal-deep"
          >
            Back to history
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-teal">Private feedback · Visible only to you</p>
          <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">{data.topic}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/viva?subject=${data.subjectCode}`}
            className="inline-flex min-h-11 items-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
          >
            Practice this topic solo first
          </Link>
          <Button variant="outline" onClick={() => void handleDownloadTranscript()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download my transcript
          </Button>
        </div>
      </div>

      {data.demoNotice && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong>{' '}
          {data.demoNotice.replace(/^Demo response:\s*/i, '')}
        </div>
      )}

      {/* Scorecard */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold text-ink-muted">Clarity</p>
          <p className="mt-1 text-3xl font-bold text-teal-deep" style={{ fontFamily: 'var(--font-display)' }}>
            {data.scorecard.clarityScore ?? '—'} <span className="text-base font-medium text-ink-muted">/ 5</span>
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold text-ink-muted">Structure</p>
          <p className="mt-1 text-3xl font-bold text-teal-deep" style={{ fontFamily: 'var(--font-display)' }}>
            {data.scorecard.structureScore ?? '—'} <span className="text-base font-medium text-ink-muted">/ 5</span>
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-semibold text-ink-muted">Time spoken</p>
          <p className="mt-1 text-3xl font-bold text-teal-deep" style={{ fontFamily: 'var(--font-display)' }}>
            {data.scorecard.totalSpeakingSeconds}s
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            E:{data.scorecard.roleCounts.explainer} · Q:{data.scorecard.roleCounts.questioner} · S:{data.scorecard.roleCounts.summarizer}
          </p>
        </div>
      </section>

      {/* Suggestions */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold text-teal-deep">2–3 calm suggestions</h2>
        <ul className="mt-2.5 space-y-2 text-sm text-ink">
          {data.scorecard.suggestions.map((s) => (
            <li key={s}>• {s}</li>
          ))}
        </ul>
      </section>

      {/* Badges received */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold text-teal-deep">Badges received (anonymous)</h2>
        {data.badgesReceived.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {data.badgesReceived.map((b, i) => (
              <span
                key={`${b.badgeTypeId}-${i}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-amber px-3.5 text-xs font-semibold text-on-amber"
              >
                {b.label_en} · <span lang="ta" style={{ fontFamily: 'var(--font-tamil)' }}>{b.label_ta}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">
            No badges recorded for this session yet — showing up and practicing still counts.
          </p>
        )}
        {data.isTwoPersonRoom && (
          <p className="mt-2 text-xs text-ink-muted">
            From a peer (in a 2-person circle, anonymity is nominal).
          </p>
        )}
      </section>

      {/* Quiet Mutual Practice Partner request */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-teal-deep">Enjoyed practicing with someone?</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Requests stay completely hidden unless both of you add each other.
            </p>
          </div>
          <Button variant="outline" onClick={() => setPartnerOpen((v) => !v)}>
            Add as Practice Partner
          </Button>
        </div>
        {partnerOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (partnerPseudo.trim().length < 2) return;
              void apiRequest<{ message: string }>('/api/partners/request', {
                method: 'POST',
                body: {
                  targetPseudonym: partnerPseudo.trim(),
                  sharedSubject: data.subjectCode,
                },
              })
                .then((res) => {
                  setPartnerStatus(res.message);
                  setPartnerPseudo('');
                })
                .catch(() => setPartnerStatus('Could not record request right now.'));
            }}
            className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={partnerPseudo}
              onChange={(e) => setPartnerPseudo(e.target.value)}
              placeholder="Enter peer's circle pseudonym"
              aria-label="Peer pseudonym"
              className="min-h-11 flex-1 rounded-lg border border-line-strong bg-paper px-3 text-xs text-ink focus:border-teal"
            />
            <Button type="submit">Send private request</Button>
          </form>
        )}
        {partnerStatus && (
          <p className="mt-2 text-xs text-teal-deep" role="status">
            {partnerStatus}
          </p>
        )}
      </section>

      {/* Minutes Box summary (Option A) */}
      {minutesPending && (
        <div
          role="status"
          className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-ink-muted"
        >
          Preparing your gentle Minutes Box summary…
        </div>
      )}
      {minutesNotice && !minutesSummary && (
        <div
          role="status"
          className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-ink-muted"
        >
          {minutesNotice}{' '}
          <Link to="/history" className="font-semibold text-teal-deep underline underline-offset-2">
            Open History
          </Link>
        </div>
      )}
      {minutesSummary && (
        <MinutesSummaryCard
          summary={minutesSummary}
          onDelete={handleDeleteMinutes}
          deleting={deletingMinutes}
        />
      )}

      {/* Say it again */}
      <section className="space-y-4 rounded-2xl border border-teal/40 bg-surface p-5">
        <div>
          <h2 className="text-base font-bold text-teal-deep">Say it again (private retry)</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Try explaining one turn more clearly and compare before vs after privately.
          </p>
        </div>

        {data.ownTurns.length > 0 && (
          <form onSubmit={(e) => void handleSayItAgain(e)} className="space-y-3">
            <Select
              ariaLabel="Choose turn to retry"
              value={String(selectedTurnIdx)}
              onValueChange={(v) => setSelectedTurnIdx(Number(v))}
              options={data.ownTurns.map((t, idx) => ({
                value: String(idx),
                label: `Round ${t.roundNumber} · ${t.role}: ${t.text.slice(0, 60)}`,
              }))}
              triggerClassName="bg-paper text-xs"
            />
            <textarea
              rows={3}
              value={revisedText}
              onChange={(e) => setRevisedText(e.target.value)}
              placeholder="Write a clearer version using key terms and a short closing sentence…"
              className="w-full rounded-lg border border-line-strong bg-paper p-3 text-sm text-ink"
            />
            {localAudioUrl && (
              <div className="space-y-1 rounded-xl border border-line bg-paper p-3">
                <p className="text-[11px] font-semibold text-teal-deep">
                  Local-only replay (cleared on logout / close, never uploaded)
                </p>
                <audio controls src={localAudioUrl} className="w-full" />
              </div>
            )}
            {retryError && <p className="text-xs text-brick">{retryError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={retrying || transcribing}>
                {retrying ? 'Comparing…' : 'Compare before & after'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void toggleSayItAgainRecording()}
                disabled={transcribing}
              >
                {recording ? <Square className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
                {transcribing ? 'Transcribing…' : recording ? 'Stop recording' : 'Say it by voice'}
              </Button>
            </div>
          </form>
        )}

        {retryResult && (
          <div className="space-y-3 rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs font-semibold text-teal-deep">{retryResult.encouragement}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-surface p-3 text-xs">
                <p className="font-semibold text-ink-muted">Before</p>
                <p className="mt-1 text-ink">{retryResult.before.text || '—'}</p>
                <p className="mt-2 font-medium text-ink-muted">
                  Clarity {retryResult.before.clarityScore ?? '—'} · Structure {retryResult.before.structureScore ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-teal bg-surface p-3 text-xs">
                <p className="font-semibold text-teal-deep">After</p>
                <p className="mt-1 text-ink">{retryResult.after.text}</p>
                <p className="mt-2 font-semibold text-teal-deep">
                  Clarity {retryResult.after.clarityScore ?? '—'} ({retryResult.clarityDelta >= 0 ? '+' : ''}{retryResult.clarityDelta}) · Structure {retryResult.after.structureScore ?? '—'} ({retryResult.structureDelta >= 0 ? '+' : ''}{retryResult.structureDelta})
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Own turns */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-teal-deep">Your turns</h2>
        <ul ref={listRef} className="space-y-2.5">
          {data.ownTurns.map((turn) => (
            <li key={turn.turnIndex} className="rounded-2xl border border-line bg-surface p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-teal-deep">
                  Round {turn.roundNumber} · {turn.role}
                </span>
                {turn.questionQualityLabel ? (
                  <span className="rounded-full border border-line bg-paper px-2.5 py-0.5">
                    Question quality: {turn.questionQualityLabel.replace(/_/g, ' ')}
                  </span>
                ) : (
                  <span className="text-ink-muted">
                    Clarity {turn.clarityScore}/5 · Structure {turn.structureScore}/5
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-ink">{turn.text}</p>
              {turn.glossaryTermsHit.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {turn.glossaryTermsHit.map((term) => (
                    <span
                      key={term}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-0.5 font-medium text-ink"
                    >
                      {term}
                      <SaveToWordBankButton
                        term={term}
                        subjectCode={data.subjectCode}
                        source="feedback"
                      />
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
